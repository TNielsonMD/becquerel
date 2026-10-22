import test from 'node:test';
import assert from 'node:assert/strict';
import { AuthApiError, type User } from '@supabase/supabase-js';
import { createBackend, type BackendOptions } from '../../backend/src/lifecycle';
import { ensureAuthorizedMember, ensureAuthorizedProfile } from '../../lib/auth/authorization-policy';
import { canManageSecondLookCatalog } from '../../lib/second-look/catalog';
import { canManageRadiopaedia } from '../../lib/radiopaedia/topicMapping';
import { pricingHarness, PRICING_INPUT } from './helpers/pricing-harness';
import { USER_A, deferred } from './helpers/route-harness';
import { request, openHttp } from './backend/raw-http';
const origin='http://localhost:39500', path='/api/developer/model-pricing';
async function fixture(run:(f:Awaited<ReturnType<typeof pricingHarness>> & {port:number;backend:ReturnType<typeof createBackend>})=>Promise<void>, options:BackendOptions={}) {
 const f=await pricingHarness();
 const backend=createBackend({...options,developerAllowedOrigins:[origin],authDependencies:{verifyToken:async token=>token==='a'?{data:{user:{id:USER_A,email:'member0@example.invalid'} as User},error:null}:{data:{user:null},error:new AuthApiError('Synthetic invalid token',401,'bad_jwt')},authorizeMember:ensureAuthorizedMember,authorizeUser:ensureAuthorizedProfile,developerPermission:canManageSecondLookCatalog,mappingPermission:canManageRadiopaedia}});
 const {port}=await backend.listen().catch(async error=>{await f.close();throw error;}),revoke=(await import('./backend/loopback-preload.mjs' as string)).allowBackendPort(port);
 try{await run({...f,port,backend});await backend.application.drain();}
 finally{await backend.shutdown();revoke();await f.close();assert.equal(backend.application.pendingWork(),0);}
}
function call(port:number,body:unknown=PRICING_INPUT,token='a',extra:string[]=[],url=path,method='POST'){
 const text=typeof body==='string'?body:JSON.stringify(body);
 return request(port,url,['Origin: '+origin,...(token?['Authorization: Bearer '+token]:[]),'Content-Type: application/json','Content-Length: '+Buffer.byteLength(text),...extra],method,text);
}
test('Pricing listening HTTP auth matrix, fresh membership/permission and effect-free CORS',()=>fixture(async f=>{
 for(const token of ['', 'invalid']){assert.equal((await call(f.port,PRICING_INPUT,token)).status,401);assert.equal(f.calls.length,0);}
 for(const [active,developer,mapping]of [[false,true,true],[true,false,false],[true,false,true]]){
  Object.assign(f.h.tables.allowed_users[0],{is_active:active,can_manage_second_look_catalog:developer,can_manage_radiopaedia:mapping});
  assert.equal((await call(f.port)).status,403);assert.equal(f.calls.length,0);
 }
 const effects=f.h.calls.length;
 const preflight=await request(f.port,path,['Origin: '+origin,'Access-Control-Request-Method: POST','Access-Control-Request-Headers: authorization, content-type'],'OPTIONS');
 assert.equal(preflight.status,204);assert.equal(preflight.headers['access-control-allow-origin'],origin);assert.equal(preflight.headers['access-control-allow-credentials'],undefined);assert.equal(f.h.calls.length,effects);
 for(const headers of [['Origin: https://unapproved.invalid','Access-Control-Request-Method: POST','Access-Control-Request-Headers: authorization'],['Origin: '+origin,'Access-Control-Request-Method: DELETE','Access-Control-Request-Headers: authorization'],['Origin: '+origin,'Access-Control-Request-Method: POST','Access-Control-Request-Headers: authorization, x-role']])assert.ok((await request(f.port,path,headers,'OPTIONS')).status>=400);
 assert.equal(f.h.calls.length,effects);
 Object.assign(f.h.tables.allowed_users[0],{is_active:true,can_manage_second_look_catalog:true,can_manage_radiopaedia:false});
 const saved=await call(f.port,{...PRICING_INPUT,backfill:false});assert.equal(saved.status,200);assert.deepEqual(saved.body,{ok:true,updated:0});assert.match(saved.headers['cache-control'],/no-store/);
 f.h.tables.allowed_users[0].can_manage_second_look_catalog=false;
 assert.equal((await call(f.port,{...PRICING_INPUT,effectiveFrom:'2026-11-01T00:00:00Z'})).status,403);assert.equal(f.calls.length,1);
}));
test('Pricing strict HTTP schemas, query/body limits and bearer parsing have no pricing effects',()=>fixture(async f=>{
 for(const body of [{...PRICING_INPUT,actorId:USER_A},{...PRICING_INPUT,model:'bad/name'},{...PRICING_INPUT,input:-1},{...PRICING_INPUT,backfill:'true'},'{',JSON.stringify(PRICING_INPUT)+' '.repeat(33*1024)]){
  const r=await call(f.port,body);assert.ok([400,413].includes(r.status));assert.equal(f.calls.length,0);assert.doesNotMatch(r.text,/synthetic-offline-key|stack|SQL/);
 }
 assert.equal((await call(f.port,PRICING_INPUT,'a',[],path+'?actor=forged')).status,400);
 assert.equal((await call(f.port,PRICING_INPUT,'a',['Content-Encoding: gzip'])).status,415);
 assert.equal((await call(f.port,PRICING_INPUT,'a',['Authorization: Bearer b'])).status,401);
 for(const method of ['GET','PATCH','DELETE'])assert.equal((await call(f.port,PRICING_INPUT,'a',[],path,method)).status,405);
 assert.equal(f.calls.length,0);
}));
test('Pricing listening HTTP preserves SQL effective window, response and known-cost immutability',()=>fixture(async f=>{
 await f.usage(2);await f.db.exec('update member_model_usage set estimated_cost_usd=42 where id=(select min(id::text)::uuid from member_model_usage)');
 const result=await call(f.port);assert.equal(result.status,200);assert.deepEqual(result.body,{ok:true,updated:1});
 const rows=(await f.db.query<any>('select estimated_cost_usd,pricing_id from member_model_usage order by estimated_cost_usd')).rows;
 assert.equal(Number(rows[0].estimated_cost_usd),.00025);assert.equal(Number(rows[1].estimated_cost_usd),42);assert.equal(rows[1].pricing_id,null);
 const duplicate=await call(f.port);assert.equal(duplicate.status,400);assert.equal((duplicate.body as any).error.code,'pricing_duplicate');assert.equal((await f.db.query('select * from model_pricing')).rows.length,1);
}));
for(const stage of ['insert-ack','scan','update-ack'])test('Pricing HTTP uncertain '+stage+' retains committed state and never replays',()=>fixture(async f=>{
 await f.usage(2);f.setBefore(async c=>{if(stage==='scan'&&c.method==='GET'&&c.table==='member_model_usage')return Response.json({code:'synthetic',message:'SECRET_SQL'},{status:400});});
 f.setAfter(async c=>{if(stage==='insert-ack'&&c.method==='POST'||stage==='update-ack'&&c.method==='PATCH')return Response.json({code:'lost_ack',message:'SECRET_SQL'},{status:400});});
 const r=await call(f.port);assert.equal(r.status,503);assert.equal((r.body as any).error.code,'pricing_uncertain');assert.doesNotMatch(r.text,/SECRET_SQL|synthetic-offline-key/);
 assert.equal((await f.db.query('select * from model_pricing')).rows.length,1);
 assert.equal((await f.db.query('select * from member_model_usage where estimated_cost_usd is not null')).rows.length,stage==='update-ack'?1:0);
 assert.equal(f.calls.filter(c=>c.method==='POST').length,1);
}));
test('Pricing deadline returns readable uncertainty, drains late insert and stops all later work',()=>fixture(async f=>{
 const entered=deferred(),release=deferred();f.setAfter(async c=>{if(c.method==='POST'){entered.resolve();await release.promise;}});
 const response=call(f.port);await entered.promise;try{const r=await response;assert.equal(r.status,504);assert.equal(r.headers['access-control-allow-origin'],origin);assert.equal((r.body as any).error.code,'privileged_timeout');}finally{release.resolve();}
 await f.backend.application.drain();assert.equal(f.calls.length,1);assert.equal((await f.db.query('select * from model_pricing')).rows.length,1);
},{modelPricingDeadlineMs:100}));
test('Pricing client disconnect after insert never rolls back or begins a scan',()=>fixture(async f=>{
 const entered=deferred(),release=deferred();f.setAfter(async c=>{if(c.method==='POST'){entered.resolve();await release.promise;}});
 const disconnected=deferred();f.backend.server.once('connection',socket=>socket.once('close',()=>disconnected.resolve()));
 const body=JSON.stringify(PRICING_INPUT),connection=openHttp(f.port,`POST ${path} HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer a\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`);
 const response=connection.response.catch(()=>{});await entered.promise;connection.socket.destroy();await response;await disconnected.promise;release.resolve();await f.backend.application.drain();assert.equal(f.calls.length,1);assert.equal((await f.db.query('select * from model_pricing')).rows.length,1);
}));

for(const mode of ['normal','pending','lost'])test('Copied compiled pricing runtime with historical SQL: '+mode,{timeout:20000},async()=>{
 const {mkdtemp,cp,rm}=await import('node:fs/promises'),{tmpdir}=await import('node:os'),{join,resolve}=await import('node:path'),{fork}=await import('node:child_process'),{createRequire}=await import('node:module');
 const directory=await mkdtemp(join(tmpdir(),'becquerel-compiled-pricing-'));let child:ReturnType<typeof fork>|undefined;
 try{
  await cp('backend/dist',directory,{recursive:true});
  child=fork(resolve('tests/migration/backend/compiled-pricing-fixture.cjs'),[join(directory,'backend.cjs'),createRequire(resolve('package.json')).resolve('@electric-sql/pglite'),resolve('supabase/migrations/20261004120000_member_analytics.sql'),mode],{cwd:directory,execArgv:['--conditions=react-server','--import',resolve('tests/migration/backend/loopback-preload.mjs')],env:{NODE_ENV:'test',PATH:process.env.PATH},stdio:['ignore','pipe','pipe','ipc']});
  let output='';child.stderr!.on('data',x=>output+=x);child.stdout!.on('data',x=>output+=x);
  const messages:any[]=[],waiters:(()=>void)[]=[];child.on('message',m=>{messages.push(m);waiters.splice(0).forEach(fn=>fn());});const exited=new Promise<number|null>(r=>child!.once('exit',r));
  async function event(name:string,predicate=(x:any)=>true):Promise<any>{for(;;){const i=messages.findIndex(x=>x.event===name&&predicate(x));if(i>=0)return messages.splice(i,1)[0];await Promise.race([new Promise<void>(r=>waiters.push(r)),exited.then(()=>{throw Error('Compiled fixture exited: '+output);})]);}}
  let seq=0;async function command(command:string){const id=++seq;child!.send({command,id});return event('reply',x=>x.id===id);}
  const {port}=await event('ready'),revoke=(await import('./backend/loopback-preload.mjs' as string)).allowBackendPort(port);
  try{
   const preflight=await request(port,path,['Origin: '+origin,'Access-Control-Request-Method: POST','Access-Control-Request-Headers: authorization,content-type'],'OPTIONS');assert.equal(preflight.status,204);assert.equal((await command('state')).authCalls,0);
   assert.equal((await call(port,PRICING_INPUT,'invalid')).status,401);
   assert.equal((await call(port,{...PRICING_INPUT,actor:'forged'})).status,400);
   const pending=call(port);
   if(mode==='pending')await event('mutation_pending');
   const response=await pending;
   assert.equal(response.status,mode==='normal'?200:mode==='pending'?504:503);assert.equal(response.headers['access-control-allow-origin'],origin);assert.doesNotMatch(response.text,/SECRET_SQL/);
   if(mode==='pending'){assert.ok((await command('state')).pending>0);await command('release');}
   const state=await command('drain');assert.equal(state.prices.length,1);assert.equal(state.inserts,1);assert.equal(state.pending,0);assert.equal(state.unexpected,0);
   assert.equal(state.usage[0].estimated_cost_usd===null,mode!=='normal');if(mode==='normal'){assert.deepEqual(response.body,{ok:true,updated:1});assert.equal(Number(state.usage[0].estimated_cost_usd),.00025);assert.equal((await call(port)).status,400);}
   await command('revoke');assert.equal((await call(port,{...PRICING_INPUT,effectiveFrom:'2026-11-01T00:00:00Z'})).status,403);
   assert.equal((await call(port,{...PRICING_INPUT,model:'user-b',backfill:false},'b')).status,mode==='normal'?200:mode==='lost'?503:504);
   if(mode==='pending')await command('release');await command('drain');await command('stop');const stopped=await call(port);assert.equal(stopped.status,503);assert.equal(stopped.headers['access-control-allow-origin'],origin);
   child.send({command:'shutdown'});assert.equal((await event('stopped')).forced,false);assert.equal(await exited,0);assert.doesNotMatch(output,/SECRET_SQL|synthetic-private|unhandled/i);
  }finally{revoke();}
 }finally{if(child&&child.exitCode===null){child.kill('SIGKILL');await new Promise(r=>child!.once('exit',r));}await rm(directory,{recursive:true,force:true});}
});

for(const forced of [false,true])test('Pricing in-flight shutdown tracks durable insert; forced='+forced,()=>fixture(async f=>{
 const entered=deferred(),release=deferred();f.setAfter(async c=>{if(c.method==='POST'){entered.resolve();await release.promise;}});
 const response=call(f.port).catch(()=>null);await entered.promise;assert.ok(f.backend.application.pendingWork()>0);
 const shutdown=f.backend.shutdown();
 if(forced){assert.equal((await shutdown).forced,true);release.resolve();}else{release.resolve();assert.equal((await shutdown).forced,false);}
 await response;await f.backend.application.drain();assert.equal((await f.db.query('select * from model_pricing')).rows.length,1);assert.equal(f.calls.filter(c=>c.method==='POST').length,1);if(forced)assert.equal(f.calls.length,1);
},{shutdownGraceMs:forced?50:1000}));
