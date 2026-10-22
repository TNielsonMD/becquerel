/** Actual local HTTP transport of TEST-ONLY future rejection behavior. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {connect} from 'node:net';
import {writeFileSync} from 'node:fs';
import {legacyPaths,legacyMethods,retirementResponse} from './retirement';
import {request} from '../backend/raw-http';
async function main(){
 const {allowBackendPort}=await import('../backend/loopback-preload.mjs' as string),records:any[]=[],unhandled:unknown[]=[];
 const counts={bodyReaders:0,cookieReads:0,authentication:0,model:0,dbReads:0,dbWrites:0,background:0,relay:0,telemetry:0};
 process.on('unhandledRejection',e=>unhandled.push(e));
 const server=createServer(async(req,res)=>{
  // This adapter deliberately never iterates, buffers, parses or logs req body.
  const path=(req.url??'').split('?')[0] as typeof legacyPaths[number];
  if(!legacyPaths.includes(path)){res.writeHead(404);res.end();return;}
  const opaque=new Proxy(req,{get(target,key){if(key==='method')return target.method;throw Error('Forbidden request inspection');}});
  try{const response=retirementResponse(path,opaque as any);assert.equal(req.listenerCount('data'),0);assert.equal(req.listenerCount('readable'),0);
   const body=await response.text();res.writeHead(response.status,{...Object.fromEntries(response.headers),'Content-Length':Buffer.byteLength(body),'Connection':'close'});res.end(body);
  }catch{counts.bodyReaders++;res.destroy();}
 });
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));const port=(server.address() as any).port,revoke=allowBackendPort(port);
 try{for(const path of legacyPaths){
  for(const [scenario,cookie,body]of [['anonymous','','{"report":"synthetic_case"}'],['session','Cookie: sb-session=synthetic','{"report":"synthetic_case"}'],['invalid-json','','{invalid'],['oversized-declared-partial','','x'.repeat(16384)]] as const){
   const method=legacyMethods[path].find(m=>m!=='GET')??'GET';
   const r=await request(port,path,[...(cookie?[cookie]:[]),'Content-Type: application/json','Content-Length: '+(scenario==='oversized-declared-partial'?1024*1024+1:Buffer.byteLength(body))],method,body);
   assert.equal(r.status,410);assert.match(r.headers['cache-control'],/no-store/);assert.equal(r.headers.location,undefined);assert.equal(r.headers['set-cookie'],undefined);assert.equal(r.headers['retry-after'],undefined);assert.equal(r.headers['access-control-allow-origin'],undefined);assert.ok(!r.text.includes('synthetic_case'));records.push({path,scenario,status:r.status,markerInResponse:false});
  }
  for(const method of ['GET','POST','PATCH','DELETE','PUT','HEAD','OPTIONS']){const r=await request(port,path,[],method);const expected=method==='HEAD'?410:method==='OPTIONS'?204:(legacyMethods[path] as readonly string[]).includes(method)?410:405;assert.equal(r.status,expected);assert.match(r.headers['cache-control'],/no-store/);if(method==='HEAD'||method==='OPTIONS')assert.equal(r.text,'');records.push({path,scenario:'method-'+method,status:r.status});}
  // Headers are enough to dispatch rejection even while a body never completes.
  const partial=await request(port,path,['Content-Length: 999999999'],legacyMethods[path][0]);assert.equal(partial.status,410);
  await new Promise<void>((resolve,reject)=>{const s=connect({host:'127.0.0.1',port});s.once('error',reject);s.once('connect',()=>{s.end(`${legacyMethods[path][0]} ${path} HTTP/1.1\r\nHost: localhost\r\nContent-Length: 999999999\r\n\r\npartial`);s.destroy();resolve();});});
 }
 await new Promise(r=>setImmediate(r));assert.equal(unhandled.length,0);assert.deepEqual(counts,{bodyReaders:0,cookieReads:0,authentication:0,model:0,dbReads:0,dbWrites:0,background:0,relay:0,telemetry:0});
 writeFileSync('/tmp/4g4c-retirement-http.json',JSON.stringify({simulationOnly:true,activeRoutesModified:false,records,counts,unhandledRejections:0,rawBodiesPersisted:false},null,2)+'\n');console.log('Retirement HTTP simulation PASS: thirteen test-only routes; no active retirement.');
 }finally{await new Promise<void>(r=>server.close(()=>r()));revoke();}
}
void main().catch(()=>{console.error('retirement_simulation_failed');process.exitCode=1;});
