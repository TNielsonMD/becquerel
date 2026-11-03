import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {once, EventEmitter} from 'node:events';
import {readFileSync} from 'node:fs';
import type {ServerResponse} from 'node:http';
import type {User} from '@supabase/supabase-js';
import {createBackend, type BackendOptions} from '../../backend/src/lifecycle';
import {afterResponseScheduler} from '../../backend/src/clinical/accounting';
import {ensureAuthorizedProfile} from '../../lib/auth/authorization-policy';
import {RouteHarness, deferred, REPORT, USER_A} from './helpers/route-harness';
import {request} from './backend/raw-http';

// This contract comes from the unchanged historical migration, not the correction.
const sql=readFileSync('supabase/migrations/20261005100000_becqi.sql','utf8');
const categories=[...sql.match(/check\(failure_category in \(([^)]+)\)\)/)![1].matchAll(/'([^']+)'/g)].map(x=>x[1]);
async function bounded<T>(p:Promise<T>,ms=3000):Promise<T>{let timer:ReturnType<typeof setTimeout>;try{return await Promise.race([p,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('Synchronization deadline exceeded')),ms);})]);}finally{clearTimeout(timer!);}}
async function fixture(run:(f:any)=>Promise<void>,options:Omit<BackendOptions,'authDependencies'> & {authDependencies?:Partial<NonNullable<BackendOptions['authDependencies']>>}={}){
 const h=new RouteHarness().install(),pending=deferred(),update=deferred(),events:string[]=[],sockets:net.Socket[]=[];
 h.tables.profiles=[{user_id:USER_A,email:'member0@example.invalid',first_name:'Synthetic',last_name:'Member',display_name:'S. Member'}];
 h.tables.user_preferences=[{user_id:USER_A,theme:'refined-blue',second_look_enabled:true,major_edits_only:true,learn_enabled:true,review_mode:'full',font_family:'system',font_size:'medium'}];
 for(const t of ['second_look_concepts','second_look_concept_aliases','second_look_taxonomy_values','second_look_taxonomy_aliases','second_look_concept_applicability','second_look_user_utility_state','second_look_global_utility','review_events'])h.tables[t]=[];
 const f:any={h,events,sockets,pending,update,beforeUpdate:async()=>{},afterUpdate:async()=>{},patches:0,violations:0,closed:deferred()};
 const original=h.fetch;
 h.fetch=async(input,init)=>{
  const r=new Request(input,init),table=new URL(r.url).pathname.split('/').at(-1);
  if(table==='member_api_requests'&&r.method==='PATCH'){
   f.patches++;events.push('update-entered');update.resolve();await f.beforeUpdate();
   if(f.failureMode==='reject')return Response.json({message:'Synthetic finalization failure'},{status:400});
   const row=await r.clone().json();
   if(row.failure_category!==null&&!categories.includes(row.failure_category)){f.violations++;events.push('constraint-rejected');return Response.json({code:'23514',message:'Synthetic CHECK rejection'},{status:400});}
   const result=await original(r);events.push('update-committed');if(f.failureMode==='lost_ack')return Response.json({message:'Synthetic lost acknowledgement'},{status:400});await f.afterUpdate();events.push('update-acknowledged');return result;
  }
  const result=await original(r);
  if(table==='member_api_requests'&&r.method==='POST'){events.push('pending-committed');pending.resolve();}
  return result;
 };
 const backend=createBackend({...options,authDependencies:{verifyToken:async()=>({data:{user:{id:USER_A,email:'member0@example.invalid'}as User},error:null}),authorizeUser:ensureAuthorizedProfile,developerPermission:async()=>false,mappingPermission:async()=>false,...options.authDependencies}});f.backend=backend;
 backend.server.on('request',(q,r)=>{q.on('aborted',()=>events.push('request-aborted'));r.on('close',()=>{events.push('response-closed');f.closed.resolve();});});
 const {port}=await backend.listen();f.port=port;const revoke=(await import('./backend/loopback-preload.mjs'as string)).allowBackendPort(port);
 f.upload=async()=>{const socket=net.connect({host:'127.0.0.1',port,allowHalfOpen:true});sockets.push(socket);socket.on('error',()=>{});socket.on('data',()=>{});await once(socket,'connect');socket.write('POST /api/review HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer synthetic\r\nTransfer-Encoding: chunked\r\n\r\n40000\r\n'+'x'.repeat(262144)+'\r\n');return socket;};
 try{await run(f);}finally{for(const socket of sockets)socket.destroy();await backend.shutdown();await bounded(backend.application.drain());revoke();await h.close();assert.equal(backend.application.pendingWork(),0);}
}
function terminal(f:any,status=499){assert.equal(f.violations,0);assert.equal(f.patches,1);assert.equal(f.h.tables.member_api_requests.length,1);const row=f.h.tables.member_api_requests[0];assert.equal(row.outcome,'failed');assert.equal(row.http_status,status);assert.ok(row.finished_at);assert.equal(row.failure_category,status===503?'unavailable':'interrupted');}

test('Real Node: cancelled partial upload satisfies historical SQL constraint',()=>fixture(async f=>{const socket=await f.upload();await bounded(f.pending.promise);socket.destroy();await bounded(f.backend.application.drain());terminal(f);assert.equal(f.h.providerCalls.length,0);assert.equal(f.h.tables.member_model_usage.length,0);}));
test('Real Node: timeout closes both socket halves and drains accounting without peer cooperation',()=>fixture(async f=>{const socket=await f.upload();const eof=once(socket,'end');await bounded(f.pending.promise);await bounded(eof);await bounded(f.backend.application.drain(),200);terminal(f);assert.ok(f.events.includes('request-aborted'));assert.equal(f.h.providerCalls.length,0);},{requestTimeoutMs:40,headersTimeoutMs:40}));

test('Scheduler cancellation releases a response with no finish/close and supports late registration',async()=>{
 const response=new EventEmitter() as ServerResponse,controller=new AbortController(),tracked:Promise<any>[]=[],gate=deferred();
 const schedule=afterResponseScheduler(response,p=>{tracked.push(p);return p;},()=>{},controller.signal);
 controller.abort('client_disconnect');let called=0;schedule(async()=>{called++;await gate.promise;});
 await bounded(Promise.resolve().then(()=>assert.equal(called,1)));assert.equal(tracked.length,1);gate.resolve();await bounded(Promise.all(tracked));assert.equal(response.listenerCount('close'),0);assert.throws(()=>schedule(async()=>{}));
});

test('Real Node: cancelled paused authentication settles at its deadline without ledger or provider',()=>{const entered=deferred(),release=deferred();return fixture(async f=>{try{const socket=await f.upload();await bounded(entered.promise);socket.destroy();await bounded(f.closed.promise);release.resolve();await bounded(f.backend.application.drain());assert.equal(f.h.tables.member_api_requests.length,0);assert.equal(f.h.providerCalls.length,0);}finally{release.resolve();}},{authenticationDeadlineMs:100,authDependencies:{verifyToken:async()=>{entered.resolve();await release.promise;return {data:{user:{id:USER_A,email:'member0@example.invalid'}as User},error:null};}}});});

test('Real Node: cancellation after pending insert and immediate shutdown drain asynchronous update',()=>fixture(async f=>{const entered=deferred(),release=deferred();f.beforeUpdate=async()=>{entered.resolve();await release.promise;};try{const socket=await f.upload();await bounded(f.pending.promise);socket.destroy();await bounded(entered.promise);let done=false;const stopped=f.backend.shutdown().then((x:any)=>{done=true;return x;});await Promise.resolve();assert.equal(done,false);assert.ok(f.backend.application.pendingWork()>0);release.resolve();assert.equal((await bounded<any>(stopped)).forced,false);terminal(f);assert.ok(f.events.indexOf('response-closed')<f.events.indexOf('update-committed'));}finally{release.resolve();}}));

test('Real Node: shutdown reserves bounded time for cooperative abort accounting',()=>fixture(async f=>{await f.upload();await bounded(f.pending.promise);assert.equal((await bounded<any>(f.backend.shutdown())).forced,true);assert.equal(f.backend.application.pendingWork(),0);terminal(f,503);},{shutdownGraceMs:200}));

test('Real Node: forced deadline cannot promise persistence of an unacknowledged update',()=>fixture(async f=>{const release=deferred();f.beforeUpdate=()=>release.promise;try{const socket=await f.upload();await bounded(f.pending.promise);socket.destroy();await bounded(f.update.promise);const start=performance.now();assert.equal((await bounded<any>(f.backend.shutdown())).forced,true);assert.ok(performance.now()-start<500);assert.equal(f.h.tables.member_api_requests[0].outcome,'pending');assert.ok(f.backend.application.pendingWork()>0);}finally{release.resolve();await bounded(f.backend.application.drain());}terminal(f);},{shutdownGraceMs:100}));

for(const lost of [false,true])test('Real Node: '+(lost?'lost acknowledgement after commit':'database rejects finalization')+' is not retried or called durable',()=>fixture(async f=>{
 const errors:string[]=[],saved=console.error;console.error=(...x)=>errors.push(x.join(' '));
 f.failureMode=lost?'lost_ack':'reject';
 try{const socket=await f.upload();await bounded(f.pending.promise);socket.destroy();await bounded(f.backend.application.drain());assert.equal(f.patches,1);assert.equal(f.h.tables.member_api_requests[0].outcome,lost?'failed':'pending');assert.equal(f.h.tables.member_model_usage.length,0);assert.equal(f.h.providerCalls.length,0);assert.ok(errors.some(x=>x==='Member analytics persistence failed; usage may be incomplete.'));assert.doesNotMatch(errors.join(' '),/synthetic-offline-key|Bearer/);}finally{console.error=saved;}
}));

for(const fail of [false,true])test('Real Node: '+(fail?'provider failure':'successful provider')+' accounts once under the SQL contract',()=>fixture(async f=>{if(fail)f.h.provider=async()=>{throw Error('Synthetic provider failure');};const body=JSON.stringify({report:REPORT});const result=await request(f.port,'/api/impression',['Authorization: Bearer synthetic','Content-Length: '+Buffer.byteLength(body)],'POST',body);await bounded(f.backend.application.drain());assert.equal(result.status,fail?400:200);assert.equal(f.h.providerCalls.length,1);assert.equal(f.patches,1);assert.equal(f.violations,0);assert.equal(f.h.tables.member_api_requests[0].outcome,fail?'failed':'success');assert.equal(f.h.tables.member_model_usage.length,fail?0:1);}));

test('Real Node: accepted simulated provider finishing after disconnect retains actual usage once',()=>fixture(async f=>{
 const entered=deferred(),release=deferred(),original=f.h.provider;f.h.provider=async(params:any)=>{entered.resolve();await release.promise;return original(params);};
 const body=JSON.stringify({report:REPORT}),socket=net.connect({host:'127.0.0.1',port:f.port});f.sockets.push(socket);socket.on('error',()=>{});await once(socket,'connect');socket.write('POST /api/impression HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer synthetic\r\nContent-Length: '+Buffer.byteLength(body)+'\r\n\r\n'+body);
 try{await bounded(entered.promise);const row=f.h.tables.member_api_requests[0];assert.equal(row.outcome,'pending');socket.destroy();await bounded(f.closed.promise);assert.equal(f.patches,0);release.resolve();await bounded(f.backend.application.drain());terminal(f);assert.equal(f.h.providerCalls.length,1);assert.equal(f.h.tables.member_model_usage.length,1);assert.equal(row.model_calls,1);assert.equal(f.h.tables.member_model_usage[0].request_id,row.id);}finally{release.resolve();}
}));
