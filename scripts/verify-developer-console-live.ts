/** Opt-in metadata-only integration checks; never prints credentials or report content. */
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {createServerClient} from '@supabase/ssr';
import {loadMemberAnalytics} from '../lib/member-analytics/data';
import {costFor,reviewsFor,qualifyingActivity,dayKey,DAY} from '../lib/member-analytics/metrics';
import type {ConsoleData} from '../lib/developer-console/types';
async function main() {
 assert.equal(process.env.CONSOLE_LIVE_VERIFY,'true');
 const origin=process.env.CONSOLE_VERIFY_ORIGIN??'http://localhost:3000';
 assert.ok(['http://localhost:3000','https://www.becquerel.app'].includes(origin));
 const db=createClient(process.env.SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false}});
 const data=await loadMemberAnalytics();assert.equal(data.warnings.length,0);
 for(const scope of ['all','beta']) {
  const {data:snapshot,error}=await db.rpc('developer_console_snapshot',{p_scope:scope});if(error)throw error;
  const d=snapshot as ConsoleData;
  const ids=new Set(data.members.filter(m=>scope==='all'||!m.isDeveloper).map(m=>m.userId));
  const requests=scope==='all'?data.requests:data.requests.filter(r=>ids.has(r.user_id));
  const reviews=reviewsFor(requests),cost=costFor(data,requests),lifetime=d.costs.find(c=>c.label==='Recorded lifetime')!;
  assert.equal(d.kpis.reviews,reviews.length);assert.equal(d.kpis.full_count,reviews.filter(r=>r.feature==='review').length);assert.equal(d.kpis.impression_count,reviews.filter(r=>r.feature==='impression').length);
  assert.ok(Math.abs(lifetime.cost-cost.known)<1e-9);assert.equal(lifetime.unknown,cost.unknown);
  const mau=data.members.filter(m=>(scope==='all'||!m.isDeveloper)&&qualifyingActivity(data,m.userId).some(at=>Date.parse(at)>=Date.parse(d.meta.now)-30*DAY)).length;
  assert.equal(d.kpis.mau,mau);
  for(const row of d.members)assert.equal(row.product_days,new Set(qualifyingActivity(data,row.user_id).map(dayKey)).size);
  assert.ok(Math.abs(d.members.reduce((n,m)=>n+m.cost,0)+d.unattributed_cost-lifetime.cost)<1e-9,'Per-user spend must reconcile for the current small test cohort.');
  console.log(`PASS ${scope}: global/member review modes, MAU and exact ledger costs reconcile`);
 }
 for(const range of ['7','30','90','183','365','all'])for(const grain of ['daily','weekly','monthly']) {
  const {data:d,error}=await db.rpc('developer_console_snapshot',{p_scope:'all',p_range:range,p_grain:grain});if(error)throw error;
  assert.ok(d.series.length<500);assert.ok(d.members.length<=25);assert.ok(d.failures.length<=30);
 }
 console.log('PASS date ranges, aggregation and bounded aggregate payloads');
 const developer=data.members.find(m=>m.isActive&&m.isDeveloper&&m.userId)!,regular=data.members.find(m=>m.isActive&&!m.isDeveloper&&m.userId)!;assert.ok(developer&&regular);
 async function login(email:string) {
  const {data:link,error}=await db.auth.admin.generateLink({type:'magiclink',email});if(error)throw error;
  const cookies=new Map<string,string>();const client=createServerClient(process.env.SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{cookies:{getAll:()=>[...cookies].map(([name,value])=>({name,value})),setAll:items=>items.forEach(i=>cookies.set(i.name,i.value))}});
  const {error:loginError}=await client.auth.verifyOtp({token_hash:link.properties.hashed_token,type:'magiclink'});if(loginError)throw loginError;
  return {client,headers:()=>({Cookie:[...cookies].map(([name,value])=>`${name}=${value}`).join('; ')})};
 }
 const admin=await login(developer.email),normal=await login(regular.email);
 try {
  for(const path of ['/developer/analytics','/developer/costs','/developer/system']) {
   const response=await fetch(origin+path,{headers:admin.headers()});assert.equal(response.status,200);const html=await response.text();assert.ok(!html.includes('Console data is temporarily unavailable'));
   assert.equal((await fetch(origin+path,{headers:normal.headers()})).status,404);
  }
  const {error}=await normal.client.rpc('developer_console_snapshot',{});assert.equal(error?.code,'42501');
  for(const table of ['member_api_requests','member_model_usage','member_interactions','model_pricing'])assert.equal((await normal.client.from(table).select('*').limit(1)).error?.code,'42501');
  console.log('PASS developer pages load; normal users denied pages, aggregate RPC and underlying cross-user tables');
  if(origin==='http://localhost:3000') {
   const before=new Set(data.requests.map(r=>r.id));
   const failed=await fetch(origin+'/api/learn',{method:'POST',headers:{...admin.headers(),'Content-Type':'application/json'},body:JSON.stringify({topicKeys:[]})});assert.equal(failed.status,400);
   let saved:Record<string,unknown>|undefined;
   for(let i=0;i<20;i++){const {data:rows}=await db.from('member_api_requests').select('*').eq('user_id',developer.userId!).order('started_at',{ascending:false}).limit(10);saved=rows?.find(r=>!before.has(r.id)&&r.outcome==='failed');if(saved)break;await new Promise(resolve=>setTimeout(resolve,250));}
   assert.ok(saved);assert.equal(saved.http_status,400);assert.equal(saved.failure_category,'unknown');assert.equal(saved.model_calls,0);
   console.log('PASS safe failed request records only status/category and does not invoke a model');
  }
 } finally {await admin.client.auth.signOut({scope:'local'});await normal.client.auth.signOut({scope:'local'});}
}
main().catch(error=>{console.error(error instanceof Error?error.message:'Console verification failed.');process.exitCode=1;});
