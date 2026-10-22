import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {writeFileSync} from 'node:fs';
import {createBackend} from '../../../backend/src/lifecycle';
import {ensureAuthorizedProfile} from '../../../lib/auth/authorization-policy';
import {RouteHarness,USER_A,deferred} from '../helpers/route-harness';
import {request} from '../backend/raw-http';
async function main(){
 const {allowBackendPort}=await import('../backend/loopback-preload.mjs' as string),h=new RouteHarness().install(),records:any[]=[],unhandled:unknown[]=[];let auth=0;
 process.on('unhandledRejection',e=>unhandled.push(e));
 const front=createServer((_q,r)=>{r.setHeader('Content-Type','text/html');r.end('<p>Controlled frontend</p>');});await new Promise<void>(r=>front.listen(0,'127.0.0.1',r));const frontPort=(front.address() as any).port,origin=`http://127.0.0.1:${frontPort}`,revokeFront=allowBackendPort(frontPort);
 const gate=deferred(),entered=deferred();let hold=false;
 const backend=createBackend({learnAllowedOrigins:[origin],resourceAllowedOrigins:[origin],primaryAllowedOrigins:[origin],supportAllowedOrigins:[origin],developerAllowedOrigins:[origin],becqiAllowedOrigins:[origin],authDependencies:{verifyToken:async()=>{auth++;if(hold){entered.resolve();await gate.promise;}return{data:{user:h.identity!},error:null};},authorizeUser:ensureAuthorizedProfile,developerPermission:async()=>false,mappingPermission:async()=>false},diagnostic:()=>{}});
 const {port}=await backend.listen(),revoke=allowBackendPort(port);
 const paths=['/api/learn','/api/library','/api/saved-topics','/api/saved-articles'];
 const call=(path:string,headers:string[]=[],method=path==='/api/learn'?'POST':'GET',body=path==='/api/learn'?'{}':'')=>request(port,path,[...headers,...(body?['Content-Type: application/json','Content-Length: '+Buffer.byteLength(body)]:[])],method,body);
 function cors(r:any,approved:boolean){assert.equal(r.headers['access-control-allow-origin'],approved?origin:undefined);assert.equal(r.headers['access-control-allow-credentials'],undefined);assert.notEqual(r.headers['access-control-allow-origin'],'*');assert.match(r.headers.vary,/Origin/);assert.match(r.headers['cache-control'],/no-store/);}
 try{
  for(const path of paths){const r=await call(path,['Origin: '+origin,'Authorization: Bearer synthetic']);assert.equal(r.status,path==='/api/learn'?400:200);cors(r,true);records.push({path,phase:'active',status:r.status,readableCORS:true});const noOrigin=await call(path,['Authorization: Bearer synthetic']);assert.equal(noOrigin.status,path==='/api/learn'?400:200);assert.equal(noOrigin.headers['access-control-allow-origin'],undefined);const wrong=await call(path,['Origin: '+origin],'PUT','');assert.equal(wrong.status,405);}
  await backend.application.drain();
  // A pending auth operation remains tracked through shutdown; stopping admits no new work.
  hold=true;const pending=call('/api/library',['Origin: '+origin,'Authorization: Bearer synthetic']);await entered.promise;backend.application.stopAcceptingRequests();const before={auth,db:h.calls.length,provider:h.providerCalls.length};
  for(const path of paths){
   const r=await call(path,['Origin: '+origin,'Authorization: Bearer synthetic']);assert.equal(r.status,503);cors(r,true);
   const denied=await call(path,['Origin: https://unapproved.invalid','Authorization: Bearer synthetic']);assert.equal(denied.status,403);cors(denied,false);
   const noOrigin=await call(path,['Authorization: Bearer synthetic']);assert.equal(noOrigin.status,503);cors(noOrigin,false);
   const wrong=await call(path,['Origin: '+origin],'PUT','');assert.equal(wrong.status,503);cors(wrong,true);
   const method=path==='/api/learn'?'POST':'GET';
   for(const [label,extra,status]of [
    ['valid',[],204],['wrong-method',['Access-Control-Request-Method: PUT'],400],['unexpected-header',['Access-Control-Request-Headers: authorization, x-context'],400],['duplicate-header',['Access-Control-Request-Headers: authorization, authorization'],400],['private-network',['Access-Control-Request-Private-Network: true'],400],['disallowed-origin',['Origin: https://unapproved.invalid'],403],
   ]as const){const replaced=extra.map(x=>x.split(':')[0].toLowerCase());const headers=['Origin: '+origin,'Access-Control-Request-Method: '+method,'Access-Control-Request-Headers: authorization, content-type'].filter(x=>!replaced.includes(x.split(':')[0].toLowerCase()));const preflight=await request(port,path,[...headers,...extra],'OPTIONS');assert.equal(preflight.status,status);cors(preflight,status!==403);if(status===204){assert.match(preflight.headers['access-control-allow-methods'],new RegExp(method));assert.equal(preflight.headers['access-control-allow-headers'],'authorization, content-type');}records.push({path,phase:'stopping',case:label,status:preflight.status,readableCORS:status!==403});}
   records.push({path,phase:'stopping',status:r.status,readableCORS:true,deniedStatus:denied.status,missingOrigin:noOrigin.status,wrongMethod:wrong.status});
  }
  assert.deepEqual({auth,db:h.calls.length,provider:h.providerCalls.length},before);
  const require=createRequire(import.meta.url),{chromium}=require(process.env.BECQUEREL_BROWSER_TEST_MODULE||'playwright-core'),browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-background-networking','--disable-component-update']}),context=await browser.newContext({serviceWorkers:'block'}),page=await context.newPage();let unexpected=0;
  await context.route('**/*',async(route:any)=>{const u=new URL(route.request().url());if([origin,`http://127.0.0.1:${port}`].includes(u.origin))await route.continue();else{unexpected++;await route.abort();}});
  try{await page.goto(origin);for(const path of paths){const result=await page.evaluate(async({port,path}:{port:number;path:string})=>{const r=await fetch(`http://127.0.0.1:${port}${path}`,{method:path==='/api/learn'?'POST':'GET',headers:{Authorization:'Bearer synthetic',...(path==='/api/learn'?{'Content-Type':'application/json'}:{})},...(path==='/api/learn'?{body:'{}'}:{})});return{status:r.status,code:(await r.json()).error.code};},{port,path});assert.deepEqual(result,{status:503,code:'shutting_down'});records.push({path,phase:'Chrome stopping',status:result.status,readableBody:true});}assert.equal(unexpected,0);}finally{await context.close();await browser.close();}
  assert.deepEqual({auth,db:h.calls.length,provider:h.providerCalls.length},before);backend.application.cancelPendingRequests();gate.resolve();await pending;await backend.application.drain();assert.equal(backend.application.pendingWork(),0);assert.deepEqual({auth,db:h.calls.length,provider:h.providerCalls.length},before);assert.equal(unhandled.length,0);
  writeFileSync('/tmp/4g4b-http-evidence.json',JSON.stringify({records,noNewAuthDatabaseOrProviderWorkAfterStopping:true,pendingWorkAtEnd:0,unhandledRejections:0,browserUnexpectedDestinations:0,rawBodiesPersisted:false},null,2)+'\n');console.log('Shutdown security matrix pass: four endpoints, active/stopping/preflight, pending work and actual Chrome readable 503.');
 }finally{gate.resolve();await backend.shutdown();await h.close();await new Promise<void>(r=>front.close(()=>r()));revoke();revokeFront();}
}
void main().catch(()=>{console.error('shutdown_fixture_failed');process.exitCode=1;});
