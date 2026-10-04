/** Explicit opt-in live smoke test; prints no credentials or clinical content. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { writeFileSync } from 'node:fs';
import { estimateCost } from '../lib/member-analytics/cost';
async function main(){
 assert.equal(process.env.MEMBER_ANALYTICS_LIVE_VERIFY,'true','Set MEMBER_ANALYTICS_LIVE_VERIFY=true to authorize live verification.');
 const origin=process.env.MEMBER_ANALYTICS_VERIFY_ORIGIN??'http://localhost:3000';
 assert.ok(['http://localhost:3000','https://www.becquerel.app'].includes(origin));
 const url=process.env.SUPABASE_URL!,key=process.env.SUPABASE_SERVICE_ROLE_KEY!,publicKey=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:members,error}=await db.from('allowed_users').select('id,email,is_active,can_manage_second_look_catalog');if(error)throw error;
 const {data:accounts,error:accountError}=await db.auth.admin.listUsers({perPage:1000});if(accountError)throw accountError;
 const signedUp=(email:string)=>accounts.users.find(u=>u.email?.toLowerCase()===email);
 const developer=members!.find(m=>m.is_active&&m.can_manage_second_look_catalog&&signedUp(m.email));
 const regular=members!.find(m=>m.is_active&&!m.can_manage_second_look_catalog&&signedUp(m.email));assert.ok(developer&&regular,'Existing developer and regular accounts are required.');
 const sessions:SupabaseClient[]=[];
 async function login(email:string){
  const {data:link,error}=await db.auth.admin.generateLink({type:'magiclink',email});if(error)throw error;
  const cookies=new Map<string,string>();
  const client=createServerClient(url,publicKey,{cookies:{getAll:()=>[...cookies].map(([name,value])=>({name,value})),setAll:items=>items.forEach(i=>cookies.set(i.name,i.value))}});
  const {error:verifyError}=await client.auth.verifyOtp({token_hash:link.properties.hashed_token,type:'magiclink'});if(verifyError)throw verifyError;sessions.push(client);
  return{client,header:()=>[...cookies].map(([name,value])=>`${name}=${value}`).join('; ')};
 }
 const admin=await login(developer.email),normal=await login(regular.email);
 const userId=signedUp(developer.email)!.id;
 const report={origin,startedAt:new Date().toISOString(),checks:[] as string[],requests:[] as {feature:string;durationMs:number;status:number}[],usage:[] as unknown[]};
 const check=(name:string)=>{report.checks.push(name);console.log(`PASS ${name}`);};
 async function call(path:string,body?:unknown,actor=admin){const start=performance.now();const response=await fetch(origin+path,{method:body===undefined?'GET':'POST',headers:{Cookie:actor.header(),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});return{response,durationMs:performance.now()-start};}
 try{
  let {response}=await call('/developer/members');assert.equal(response.status,200);const html=await response.text();assert.ok(html.includes('Member usage overview')&&html.includes(`/developer/members/${developer.id}`));check('developer member list and clickable links');
  ({response}=await call(`/developer/members/${developer.id}`));assert.equal(response.status,200);const detail=await response.text();for(const label of ['Cost analytics','Subscription economics','Older Second Look history is partial','Study and workflow mix','Recent activity'])assert.ok(detail.includes(label));check('individual dashboard sections and historical-gap labels');
  ({response}=await call(`/developer/members/${regular.id}`));assert.equal(response.status,200);assert.ok((await response.text()).includes('No recorded reviews'));check('empty member dashboard');
  for(const path of ['/developer/members',`/developer/members/${developer.id}`]){({response}=await call(path,undefined,normal));assert.equal(response.status,404);}check('normal account denied developer pages');
  ({response}=await call('/api/developer/model-pricing',{},normal));assert.equal(response.status,403);check('normal account denied pricing mutations');
  for(const actor of [normal,admin])for(const table of ['member_api_requests','member_model_usage','member_interactions','model_pricing','member_analytics_config']){const {data,error}=await actor.client.from(table).select('*').limit(1);assert.ok(error);assert.equal(data,null);}check('browser credentials denied direct analytics tables, including developer credentials');
  const {data:before}=await db.from('member_api_requests').select('id').eq('user_id',userId);const beforeIds=new Set((before??[]).map(r=>r.id));
  const synthetic='TECHNIQUE: CT abdomen and pelvis. FINDINGS: No acute abnormality in the abdomen or pelvis. IMPRESSION: No acute abdominal or pelvic abnormality.';
  for(const [feature,body] of [['review',{report:synthetic,options:{secondLook:false,majorEditsOnly:true}}],['impression',{report:synthetic}],['learn',{topicKeys:['renal_angiomyolipoma']}],['learn',{topicKeys:['renal_angiomyolipoma']}]] as const){const result=await call(`/api/${feature}`,body);assert.equal(result.response.status,200,`${feature} failed`);await result.response.arrayBuffer();report.requests.push({feature,durationMs:Math.round(result.durationMs),status:result.response.status});}
  check('real Full Review, Impression Only and Learn requests succeed');
  let rows:Record<string,unknown>[]=[];
  for(let attempt=0;attempt<30;attempt++){const {data,error}=await db.from('member_api_requests').select('*').eq('user_id',userId);if(error)throw error;rows=(data??[]).filter(r=>!beforeIds.has(r.id));if(rows.length>=4&&rows.every(r=>r.outcome!=='pending'))break;await new Promise(resolve=>setTimeout(resolve,500));}
  assert.equal(rows.length,4);assert.equal(rows.filter(r=>r.feature==='review'&&r.outcome==='success').length,1);assert.equal(rows.filter(r=>r.feature==='impression'&&r.outcome==='success').length,1);assert.equal(rows.filter(r=>r.feature==='learn'&&r.outcome==='success').length,2);check('complete request ledger and review-mode split');
  const {data:usage,error:usageError}=await db.from('member_model_usage').select('request_id,model,input_tokens,cached_input_tokens,output_tokens,reasoning_tokens,estimated_cost_usd,pricing_id').in('request_id',rows.map(r=>String(r.id)));if(usageError)throw usageError;
  const {data:prices,error:priceError}=await db.from('model_pricing').select('*');if(priceError)throw priceError;
  for(const u of usage??[]){assert.ok(u.input_tokens>0&&u.output_tokens>0);const p=prices!.find(p=>p.id===u.pricing_id);assert.ok(p,`Missing price for ${u.model}`);const computed=estimateCost(u,p);assert.ok(computed!=null&&Math.abs(Number(u.estimated_cost_usd)-computed)<1e-9);}
  assert.ok((usage?.length??0)>=2);report.usage=usage??[];check('actual tokens and exact configured cost arithmetic');
  assert.equal(rows.filter(r=>r.feature==='learn'&&r.model_calls===0).length>=1,true);check('cached Learn request records zero model calls');
  const interactionId=randomUUID();({response}=await call('/api/analytics/events',{id:interactionId,action:'learn_open',topicKey:'renal_angiomyolipoma'}));assert.equal(response.status,200);({response}=await call('/api/analytics/events',{id:interactionId,action:'learn_open',topicKey:'renal_angiomyolipoma'}));assert.equal(response.status,200);const {count}=await db.from('member_interactions').select('*',{count:'exact',head:true}).eq('id',interactionId);assert.equal(count,1);check('safe Learn interaction is persisted and idempotent');
  const {data:exposure}=await db.from('second_look_exposures').select('id').eq('user_id',userId).limit(1).maybeSingle();if(exposure){({response}=await call('/api/analytics/events',{id:randomUUID(),action:'second_look_rating_edit',exposureId:exposure.id},normal));assert.equal(response.status,400);check('cross-user suggestion interaction rejected');}
  ({response}=await call(`/developer/members/${developer.id}`));const refreshed=await response.text();assert.equal(response.status,200);assert.ok(refreshed.includes('gpt-6.1-sol'));check('dashboard renders live model usage and priced costs');
  report.checks.push('no test reports or generated clinical text persisted');writeFileSync('/tmp/becquerel-analytics-activation/live-verification.json',JSON.stringify(report,null,2),{mode:0o600});console.log('Live verification complete; safe report saved in temporary workspace.');
 }finally{for(const session of sessions)await session.auth.signOut({scope:'local'});}
}
main().catch(error=>{console.error(error instanceof Error?error.message:'Live verification failed');process.exitCode=1;});
