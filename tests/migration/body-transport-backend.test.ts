import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {once} from 'node:events';
import type {User} from '@supabase/supabase-js';
import {createBackend} from '../../backend/src/lifecycle';
import {ensureAuthorizedProfile} from '../../lib/auth/authorization-policy';
import {IMPRESSION_BODY_LIMIT as LIMIT} from '../../backend/src/clinical/body';
import {RouteHarness,REPORT,USER_A} from './helpers/route-harness';

async function fixture(run:(f:any)=>Promise<void>) {
 const h=new RouteHarness().install();
 h.tables.profiles=[{user_id:USER_A,email:'member0@example.invalid',first_name:'Synthetic',last_name:'Member',display_name:'S. Member'}];
 h.tables.user_preferences=[{user_id:USER_A,theme:'refined-blue',second_look_enabled:true,major_edits_only:true,learn_enabled:true,review_mode:'full',font_family:'system',font_size:'medium'}];
 for(const t of ['second_look_concepts','second_look_concept_aliases','second_look_taxonomy_values','second_look_taxonomy_aliases','second_look_concept_applicability','second_look_user_utility_state','second_look_global_utility','review_events'])h.tables[t]=[];
 const backend=createBackend({authDependencies:{verifyToken:async()=>({data:{user:{id:USER_A,email:'member0@example.invalid'} as User},error:null}),authorizeUser:ensureAuthorizedProfile,developerPermission:async()=>false,mappingPermission:async()=>false}});
 const lifecycle:any[]=[];
 backend.server.prependListener('request',(req,res)=>{const socket=req.socket;res.on('finish',()=>lifecycle.push({complete:req.complete,ended:req.readableEnded,bytes:socket.bytesRead,status:res.statusCode}));});
 const {port}=await backend.listen();const {allowBackendPort}=await import('./backend/loopback-preload.mjs' as string);const revoke=allowBackendPort(port);
 try{await run({h,backend,port,lifecycle,allowBackendPort});await backend.application.drain();assert.equal(h.unexpectedRequests.length,0);}
 finally{await backend.shutdown();revoke();await h.close();assert.equal(backend.application.pendingWork(),0);}
}
type WireOptions={operation?:string;size?:number;pace?:number;chunked?:boolean;headers?:string[];interrupt?:boolean;stall?:boolean;rawLength?:string;body?:Buffer;token?:boolean};
function wire(port:number,o:WireOptions={}) {
 const size=o.size??LIMIT+1;const base=JSON.stringify(o.operation==='review'?{report:REPORT,options:{secondLook:false,majorEditsOnly:false}}:{report:REPORT});
 const body=o.body??Buffer.from(base+' '.repeat(Math.max(0,size-base.length)));
 return new Promise<any>(resolve=>{
  const start=performance.now(),socket=net.connect({host:'127.0.0.1',port});let text='',error:string|undefined,sent=0,interval:ReturnType<typeof setInterval>|undefined;
  const timer=setTimeout(()=>socket.destroy(new Error('bounded test deadline')),5000);
  socket.on('error',(e:any)=>{error=e.code??e.message;});socket.on('data',b=>{text+=b;assert.ok(text.length<65536,'bounded safe response');});
  socket.on('close',()=>{clearTimeout(timer);clearInterval(interval);const split=text.indexOf('\r\n\r\n'),head=text.slice(0,split),response=text.slice(split+4);const length=Number(head.match(/content-length: (\d+)/i)?.[1]);resolve({status:Number(head.match(/^HTTP\/1.1 (\d+)/)?.[1])||null,complete:split>=0&&Buffer.byteLength(response)===length,response,bytes:Buffer.byteLength(text),error,sent,ms:performance.now()-start,head});});
  socket.on('connect',()=>{
   socket.write(`POST /api/${o.operation??'impression'} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n${o.token===false?'':'Authorization: Bearer synthetic\r\n'}${o.chunked?'Transfer-Encoding: chunked':'Content-Length: '+(o.rawLength??size)}\r\n${(o.headers??[]).map(v=>v+'\r\n').join('')}\r\n`);
   if(o.stall){socket.write(body.subarray(0,2));sent=2;return;}
   if(o.interrupt){socket.write(body.subarray(0,16384));sent=16384;setTimeout(()=>socket.destroy(),40);return;}
   const send=()=>{const b=body.subarray(sent,sent+(o.pace?16384:body.length));sent+=b.length;if(o.chunked)socket.write(b.length.toString(16)+'\r\n');socket.write(b);if(o.chunked)socket.write('\r\n');if(sent===body.length){clearInterval(interval);if(o.chunked)socket.write('0\r\n\r\n');}};
   if(o.pace)interval=setInterval(()=>{if(!socket.destroyed)send();},o.pace);else send();
  });
 });
}
function safe413(r:any){assert.equal(r.status,413);assert.equal(r.complete,true);assert.deepEqual(JSON.parse(r.response),{error:{code:'body_too_large',message:'Request unavailable.'}});assert.match(r.head,/cache-control: no-store/i);assert.match(r.head,/connection: close/i);assert.doesNotMatch(r.response,/SYNTHETIC|Bearer|report|api.key/i);}
async function rejected(f:any,status=413){await f.backend.application.drain();assert.equal(f.h.providerCalls.length,0);assert.equal(f.h.tables.member_model_usage.length,0);assert.equal(f.h.tables.member_api_requests.length,1);assert.equal(f.h.tables.member_api_requests[0].http_status,status);assert.equal(f.h.tables.member_api_requests[0].outcome,'failed');assert.equal(f.h.calls.filter((c:any)=>['POST','PATCH','DELETE'].includes(c.method)&&!['member_api_requests'].includes(c.table)).length,0);}

for(const operation of ['impression','review']) {
 for(const size of [LIMIT-1,LIMIT])test(`${operation}: valid ${size} bytes retains success`,()=>fixture(async f=>{const r=await wire(f.port,{operation,size});assert.equal(r.status,200);assert.equal(r.complete,true);assert.equal(r.error,undefined);await f.backend.application.drain();assert.equal(f.h.providerCalls.length,1);assert.equal(f.h.tables.member_model_usage.length,1);assert.equal(f.lifecycle[0].complete,true);}));
 for(const [name,extra]of Object.entries({complete:{},paced:{pace:2},chunked:{pace:2,chunked:true}}))test(`${operation}: ${name} oversized upload completes before safe 413`,()=>fixture(async f=>{const r=await wire(f.port,{operation,...extra});safe413(r);assert.equal(r.error,undefined);assert.equal(r.sent,LIMIT+1);assert.equal(f.lifecycle[0].complete,true);assert.equal(f.lifecycle[0].ended,true);await rejected(f);}));
 test(`${operation}: stalled declared upload disposal expires in bounded time`,()=>fixture(async f=>{const r=await wire(f.port,{operation,stall:true});safe413(r);assert.ok(r.ms>=1900&&r.ms<4000);assert.equal(f.lifecycle[0].complete,false);await rejected(f);}));
 test(`${operation}: cancelled upload settles without provider or partial persistence`,()=>fixture(async f=>{const r=await wire(f.port,{operation,interrupt:true});assert.equal(r.status,null);await rejected(f,499);}));
}
test('discard has a byte budget even for a large declared body',()=>fixture(async f=>{const r=await wire(f.port,{size:8*LIMIT,pace:1});safe413(r);assert.ok(r.sent<4*LIMIT);assert.ok(r.ms<1500);assert.ok(f.lifecycle[0].bytes<=2*LIMIT+65536);await rejected(f);}));
for(const rawLength of ['-1','abc','12\r\nContent-Length: 13','12\r\nTransfer-Encoding: chunked'])test('malformed framing rejected before authentication/body processing: '+JSON.stringify(rawLength),()=>fixture(async f=>{const r=await wire(f.port,{rawLength,body:Buffer.from('{}'),size:2});assert.equal(r.status,400);assert.equal(r.complete,true);assert.equal(f.h.providerCalls.length,0);assert.equal(f.h.tables.member_api_requests.length,0);}));
test('unsupported encoding remains rejected without provider',()=>fixture(async f=>{const r=await wire(f.port,{size:2,body:Buffer.from('{}'),headers:['Content-Encoding: gzip']});assert.equal(r.status,415);assert.equal(r.complete,true);await rejected(f,415);}));
test('auth and CORS still reject before disposing a declared body',()=>fixture(async f=>{for(const o of [{token:false},{headers:['Origin: https://unapproved.invalid']}]){const r=await wire(f.port,{stall:true,...o});assert.equal(r.status,o.token===false?401:403);assert.ok(r.ms<1000);}assert.equal(f.h.providerCalls.length,0);assert.equal(f.h.tables.member_api_requests.length,0);}));
test('rejection does not contaminate the next connection',()=>fixture(async f=>{safe413(await wire(f.port));const r=await wire(f.port,{size:2,body:Buffer.from('{}')});assert.equal(r.status,400);assert.equal(r.complete,true);await f.backend.application.drain();assert.deepEqual(f.h.tables.member_api_requests.map((x:any)=>x.http_status),[413,400]);assert.equal(f.h.providerCalls.length,0);}));
// A bounded TCP forwarding proxy records upstream errors independently. Its 502
// policy is a local diagnostic model, not a claim about Azure implementation.
test('controlled proxy forwards complete oversized 413 with no upstream write error',()=>fixture(async f=>{
 const upstreamErrors:string[]=[];const sockets=new Set<net.Socket>();
 const proxy=net.createServer(client=>{const upstream=net.connect({host:'127.0.0.1',port:f.port});sockets.add(client);sockets.add(upstream);let reply=Buffer.alloc(0),failed=false;client.pipe(upstream,{end:false});upstream.on('data',b=>{reply=Buffer.concat([reply,b]);assert.ok(reply.length<65536);});upstream.on('error',(e:any)=>{failed=true;upstreamErrors.push(e.code);});upstream.on('close',()=>{client.end(failed?'HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\nConnection: close\r\n\r\n':reply);});client.on('error',()=>{});client.on('close',()=>upstream.destroy());});
 proxy.listen(0,'127.0.0.1');await once(proxy,'listening');const port=(proxy.address() as net.AddressInfo).port,revoke=f.allowBackendPort(port);
 try{const r=await wire(port);safe413(r);assert.equal(r.error,undefined);assert.deepEqual(upstreamErrors,[]);assert.equal(f.lifecycle[0].complete,true);await rejected(f);}finally{for(const s of sockets)s.destroy();await new Promise<void>(r=>proxy.close(()=>r()));revoke();}
}));
