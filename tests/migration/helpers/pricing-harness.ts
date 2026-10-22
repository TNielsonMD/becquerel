import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import {privilegedHarness} from './privileged-harness';
import {USER_A,USER_B} from './route-harness';
export const PRICING_INPUT={model:'synthetic-model',effectiveFrom:'2026-10-01T00:00:00.000Z',input:2,cachedInput:.5,output:8,backfill:true};
export async function pricingHarness(){
 const h=privilegedHarness(),db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create table public.profiles(id uuid primary key);create table public.second_look_exposures(id uuid primary key);`);
 await db.exec(await readFile('supabase/migrations/20261004120000_member_analytics.sql','utf8'));
 await db.query('insert into auth.users values($1),($2)',[USER_A,USER_B]);
 const original=h.fetch,calls:{table:string;method:string;query:string;body:any}[]=[];
 let before:(call:(typeof calls)[number])=>Promise<Response|void>=async()=>{},after:typeof before=async()=>{};
 h.fetch=async(input,init)=>{
  const req=new Request(input,init),url=new URL(req.url),table=url.pathname.slice('/rest/v1/'.length);
  if(url.origin!=='https://migration-db.invalid'||!['model_pricing','member_model_usage'].includes(table))return original(input,init);
  const body=['POST','PATCH'].includes(req.method)?await req.json():null,call={table,method:req.method,query:url.search,body};calls.push(call);h.calls.push(call);
  const early=await before(call);if(early)return early;
  let rows:any[];
  try{
   if(table==='model_pricing'&&req.method==='POST')rows=(await db.query('insert into model_pricing(model,effective_from,input_usd_per_million,cached_input_usd_per_million,output_usd_per_million) values($1,$2,$3,$4,$5) returning *',[body.model,body.effective_from,body.input_usd_per_million,body.cached_input_usd_per_million,body.output_usd_per_million])).rows;
   else if(table==='model_pricing'&&req.method==='GET')rows=(await db.query('select effective_from from model_pricing where model=$1 and effective_from>$2 order by effective_from limit 1',[url.searchParams.get('model')!.slice(3),url.searchParams.get('effective_from')!.slice(3)])).rows;
   else if(table==='member_model_usage'&&req.method==='GET'){
    if(url.searchParams.get('estimated_cost_usd')!=='is.null')throw new Error('Missing null guard');
    rows=(await db.query(`select u.id,u.input_tokens::float8,u.cached_input_tokens::float8,u.output_tokens::float8,json_build_object('started_at',r.started_at) member_api_requests from member_model_usage u join member_api_requests r on r.id=u.request_id where u.model=$1 and u.estimated_cost_usd is null order by u.id limit $2 offset $3`,[url.searchParams.get('model')!.slice(3),Number(url.searchParams.get('limit')),Number(url.searchParams.get('offset'))])).rows;
   }else if(table==='member_model_usage'&&req.method==='PATCH'){
    if(url.searchParams.get('estimated_cost_usd')!=='is.null')throw new Error('Missing conditional guard');
    rows=(await db.query('update member_model_usage set pricing_id=$1,estimated_cost_usd=$2 where id=$3 and estimated_cost_usd is null returning *',[body.pricing_id,body.estimated_cost_usd,url.searchParams.get('id')!.slice(3)])).rows;
   }else throw new Error('Unsupported pricing operation');
  }catch(error){return Response.json({code:(error as any).code??'SYNTHETIC_ERROR',message:'SENSITIVE_DATABASE_DETAILS'},{status:400});}
  const late=await after(call);if(late)return late;
  if(req.headers.get('accept')?.includes('vnd.pgrst.object')){
   if(rows.length===0)return Response.json({code:'PGRST116',details:'0 rows'},{status:406});
   return Response.json(rows[0]);
  }
  return Response.json(rows);
 };
 async function usage(n=1,date=PRICING_INPUT.effectiveFrom,model=PRICING_INPUT.model){
  await db.query(`insert into member_api_requests(id,user_id,feature,started_at,outcome,duration_ms) select gen_random_uuid(),$1,'review',$2,'success',0 from generate_series(1,$3)`,[USER_A,date,n]);
  await db.query(`insert into member_model_usage(id,request_id,model,input_tokens,cached_input_tokens,output_tokens) select gen_random_uuid(),id,$1,100,20,10 from member_api_requests r where not exists(select 1 from member_model_usage u where u.request_id=r.id)`,[model]);
 }
 return{h,db,calls,usage,setBefore(fn:typeof before){before=fn;},setAfter(fn:typeof after){after=fn;},async close(){await db.close();await h.close();}};
}
