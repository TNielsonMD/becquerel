import { z } from 'zod';
import { requireAuthorizedUser, authErrorResponse } from '@/lib/auth/authorized-user';
import { canManageSecondLookCatalog } from '@/lib/second-look/catalog';
import { createAdminClient } from '@/lib/supabase/admin';
import { estimateCost, type Pricing } from '@/lib/member-analytics/cost';
const Schema = z.object({ model:z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,119}$/),effectiveFrom:z.string().datetime(), input:z.number().finite().min(0).max(1000000), cachedInput:z.number().finite().min(0).max(1000000),output:z.number().finite().min(0).max(1000000),backfill:z.boolean() }).strict();
export async function POST(request:Request) {
 let user;try{user=await requireAuthorizedUser();}catch(error){return authErrorResponse(error);}
 if(!await canManageSecondLookCatalog(user.profile.email))return Response.json({error:'Developer access required.'},{status:403});
 try{
  const input=Schema.parse(await request.json());const db=createAdminClient();
  const {data:price,error}=await db.from('model_pricing').insert({model:input.model,effective_from:input.effectiveFrom,input_usd_per_million:input.input,cached_input_usd_per_million:input.cachedInput,output_usd_per_million:input.output}).select('*').single();
  if(error||!price)return Response.json({error:'Price could not be saved. This model and effective date may already exist.'},{status:400});
  let updated=0;
  if(input.backfill){
   const {data:later,error:laterError}=await db.from('model_pricing').select('effective_from').eq('model',input.model).gt('effective_from',input.effectiveFrom).order('effective_from').limit(1).maybeSingle();if(laterError)throw laterError;
   // Collect before updating so offset pagination cannot skip rows as they disappear.
   const missing:Record<string,unknown>[]=[];
   for(let offset=0;;offset+=500){const {data,error:readError}=await db.from('member_model_usage').select('id,input_tokens,cached_input_tokens,output_tokens,member_api_requests!inner(started_at)').eq('model',input.model).is('estimated_cost_usd',null).order('id').range(offset,offset+499);if(readError)throw readError;missing.push(...data as unknown as Record<string,unknown>[]);if(data.length<500)break;}
   for(const row of missing){const parent=row.member_api_requests as {started_at:string};if(Date.parse(parent.started_at)<Date.parse(input.effectiveFrom)||later&&Date.parse(parent.started_at)>=Date.parse(later.effective_from))continue;const cost=estimateCost({input_tokens:row.input_tokens as number|null,cached_input_tokens:row.cached_input_tokens as number|null,output_tokens:row.output_tokens as number|null},price as Pricing);if(cost==null)continue;const {error:updateError}=await db.from('member_model_usage').update({pricing_id:price.id,estimated_cost_usd:cost}).eq('id',row.id).is('estimated_cost_usd',null);if(updateError)throw updateError;updated++;}
  }
  return Response.json({ok:true,updated},{headers:{'Cache-Control':'no-store'}});
 }catch{return Response.json({error:'Pricing operation could not finish. Check the saved pricing history before retrying.'},{status:400});}
}
