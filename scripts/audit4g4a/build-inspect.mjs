import {spawnSync,execFileSync,fork} from 'node:child_process';
import {readFileSync,writeFileSync,mkdtempSync,mkdirSync,copyFileSync,symlinkSync,rmSync,existsSync,readdirSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import net from 'node:net';
import assert from 'node:assert/strict';
const root=process.cwd(),destination=mkdtempSync(join(tmpdir(),'becquerel-audit-next-')),output='docs/azure-migration/audit-4g4a/build-runtime-evidence.json';
const env={NODE_ENV:'production',NEXT_TELEMETRY_DISABLED:'1',TZ:'UTC',NEXT_PUBLIC_SUPABASE_URL:'https://audit.invalid',SUPABASE_URL:'https://audit.invalid',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'synthetic-public',SUPABASE_SERVICE_ROLE_KEY:'synthetic-server',NEXT_PUBLIC_BECQUEREL_API_ORIGIN:'https://backend.invalid',MOCK_AI:'true'};
for(const k of ['PATH','HOME','TMPDIR','TEMP','TMP','LANG'])if(process.env[k])env[k]=process.env[k];
let child;
function files(path){return readdirSync(path,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(join(path,e.name)):[join(path,e.name)]);}
try{
 const paths=execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{encoding:'utf8'}).split('\0').filter(Boolean);
 for(const path of paths){if(!existsSync(path))continue;mkdirSync(dirname(join(destination,path)),{recursive:true});copyFileSync(path,join(destination,path));}
 symlinkSync(resolve('node_modules'),join(destination,'node_modules'),'dir');
 const build=spawnSync(process.execPath,[resolve('node_modules/next/dist/bin/next'),'build','--webpack'],{cwd:destination,env:{...env,NEXT_FONT_GOOGLE_MOCKED_RESPONSES:join(destination,'tests/migration/frontend/font-mock.cjs'),NODE_OPTIONS:'--import='+pathToFileURL(resolve('tests/migration/helpers/offline-preload.mjs')).href},encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024});
 if(build.status!==0)throw Error('Isolated audit build failed: '+(build.stderr||build.error||'compiler failure'));
 const routes=JSON.parse(readFileSync(join(destination,'.next/server/app-paths-manifest.json')));
 const assets=files(join(destination,'.next/static')).filter(p=>p.endsWith('.js'));
 const exposure={serverSecretReferences:0,syntheticServerValue:0,sourceMaps:files(join(destination,'.next/static')).filter(p=>p.endsWith('.map')).length,staticEducationModules:0};
 for(const file of assets){const text=readFileSync(file,'utf8');if(/SUPABASE_SERVICE_ROLE_KEY|OPENAI_API_KEY/.test(text))exposure.serverSecretReferences++;if(text.includes('synthetic-server'))exposure.syntheticServerValue++;if(text.includes('renal_cystic_lesion'))exposure.staticEducationModules++;}
 assert.equal(exposure.serverSecretReferences,0);assert.equal(exposure.syntheticServerValue,0);
 child=fork(resolve('tests/migration/audit4g3/next-server.cjs'),[destination],{cwd:destination,env,execArgv:['--import',resolve('tests/migration/backend/loopback-preload.mjs')],stdio:['ignore','pipe','pipe','ipc']});
 let diagnostics='';child.stderr.on('data',x=>diagnostics+=x);child.stdout.on('data',x=>diagnostics+=x);
 const messages=[],waiters=[];child.on('message',m=>{messages.push(m);waiters.splice(0).forEach(f=>f());});const exited=new Promise(r=>child.once('exit',r));
 async function event(name){for(;;){const i=messages.findIndex(m=>m.event===name);if(i>=0)return messages.splice(i,1)[0];await Promise.race([new Promise(r=>waiters.push(r)),exited.then(()=>{throw Error('Isolated Next fixture exited');})]);}}
 const {port}=await event('ready'),{allowBackendPort}=await import('../../tests/migration/backend/loopback-preload.mjs'),revoke=allowBackendPort(port);
 const marker='audit_case_alpha',token=[Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),Buffer.from(JSON.stringify({sub:'00000000-0000-4000-8000-000000000001',email:'synthetic@example.invalid',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'synthetic'].join('.');
 const cookie='sb-audit-auth-token=base64-'+Buffer.from(JSON.stringify({access_token:token,refresh_token:'synthetic-refresh',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'00000000-0000-4000-8000-000000000001',email:'synthetic@example.invalid'}})).toString('base64url');
 async function request(path,rsc=false){return new Promise((resolve,reject)=>{let data='';const s=net.connect({host:'127.0.0.1',port});s.setTimeout(10000,()=>s.destroy(Error('Audit SSR request deadline')));s.on('data',b=>data+=b);s.once('error',reject);s.once('end',()=>resolve(data));s.once('connect',()=>s.write(`GET ${path} HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nCookie: ${cookie}\r\nConnection: close\r\n${rsc?'RSC: 1\r\n':''}\r\n`));});}
 const observations=[];
 try{
 for(const path of ['/revisions','/profile/library','/profile/settings','/developer/members','/developer/members/00000000-0000-4000-8000-000000000001','/developer/database/learn', '/developer/analytics', '/developer/costs', '/developer/system', '/revisions?tab=learn', '/developer/database/learn?q='+marker,'/developer/analytics?range='+marker,'/developer/costs?range='+marker,'/developer/system?workflow='+marker,'/revisions?tab=learn&topic='+marker])for(const rsc of [false,true]){
  let text=await request(path,rsc),redirects=0;while(Number(text.split(' ')[1])===307&&redirects++<2){const location=text.match(/location: ([^\r]+)/i)?.[1];assert.ok(location?.startsWith('/')&&!location.startsWith('//'));text=await request(location,rsc);}const status=Number(text.split(' ')[1]),hasMarker=text.includes(marker),isFlight=text.includes('text/x-component')||text.includes('__next_f');
  assert.equal(status,200,'Expected authenticated source page: '+path.split('?')[0]+' '+(text.match(/location: ([^\r]+)/i)?.[1]??''));
  // Directly entered legacy URLs still reach Next's framework URL serialization.
  if(!path.includes('?') || path==='/revisions?tab=learn')assert.equal(hasMarker,false);
  observations.push({path:path.replace(marker,'<synthetic-context>'),response:rsc?'RSC':'HTML',status,markerInBody:hasMarker,flightPayloadPresent:isFlight,classification:path.includes(marker)?'legacy direct entry: unavoidable URL receipt':'new safe route'});
 }
 const { runNextBrowser } = await import('../../tests/migration/audit4g4a/next-browser.ts');
 await runNextBrowser({port,cookie});
 child.send({command:'state'});const state=await event('state');assert.equal(state.unexpected,0);
 child.send({command:'shutdown'});await event('stopped');assert.equal(await exited,0);
 writeFileSync(output,JSON.stringify({evidence:'E4 actual isolated production Next HTTP/HTML/Flight; synthetic Auth/database only',build:'pass',routes:Object.keys(routes).sort(),clientAssetCount:assets.length,clientExposure:exposure,observations,serverDatabaseEffects:state.effects,unexpectedDependencyAttempts:state.unexpected,rawDiagnosticsPersisted:false},null,2)+'\n');
 console.log(JSON.stringify({build:'pass',NextRoutes:Object.keys(routes).length,clientAssets:assets.length,SSRResponses:observations.length,unexpected:state.unexpected,querySerializationFinding:observations.filter(x=>x.markerInBody).length}));
 }finally{revoke();}
}finally{if(child&&child.exitCode===null){child.kill('SIGTERM');await new Promise(r=>child.once('exit',r));}rmSync(destination,{recursive:true,force:true});}
