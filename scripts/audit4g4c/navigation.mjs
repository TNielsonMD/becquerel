// Run the 4G.4A real Next/Chrome harness on current bytes in a disposable
// source copy. Its historical artifact paths cannot overwrite repository evidence.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,copyFileSync,readFileSync,symlinkSync,writeFileSync,rmSync} from 'node:fs';
import {join,dirname,resolve,relative} from 'node:path';
import {tmpdir} from 'node:os';
const root=process.cwd(),dir=mkdtempSync(join(tmpdir(),'becquerel-4g4c-nav-'));
try{
 const paths=execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{encoding:'utf8'}).split('\0').filter(Boolean);
 for(const p of paths){mkdirSync(dirname(join(dir,p)),{recursive:true});copyFileSync(p,join(dir,p));}
 writeFileSync(join(dir,'.git'),'gitdir: '+execFileSync('git',['rev-parse','--absolute-git-dir'],{encoding:'utf8'}).trim()+'\n');symlinkSync(resolve('node_modules'),join(dir,'node_modules'),'dir');
 // Test-only synchronization: clearing the report clears the opened topic; the
 // existing Learn effect then selects Learn before the next explicit Review click.
 const fixture=join(dir,'tests/migration/audit4g4a/next-browser.ts');
 const original=readFileSync(fixture,'utf8');
 const before="await page.locator('textarea').first().fill('');await page.locator('textarea').first().fill('Synthetic Case B findings');";
 const after=process.argv.includes('--reproduce-race')?before.replace(";await page.locator",";await page.waitForTimeout(100);await page.locator"):"await page.locator('textarea').first().fill('');await page.locator('nav.main-tabs button[aria-current=\"page\"]').filter({hasText:'Learn'}).waitFor();await page.locator('nav.main-tabs').getByRole('button',{name:'Review',exact:true}).click();await page.locator('textarea').first().fill('Synthetic Case B findings');";
 if(!original.includes(before))throw Error('Historical fixture changed; review synchronization.');
 writeFileSync(fixture,original.replace(before,after));
 if(process.argv.includes('--retirement-build')){
  // Compile/test future route and proxy changes ONLY in this disposable copy.
  const matrix=JSON.parse(readFileSync('docs/azure-migration/audit-4g3/legacy-retirement-matrix.json'));
  const paths=matrix.map(x=>x.route);
  for(const path of paths){const file=join(dir,'app'+path+'/route.ts'),importPath=relative(dirname(file),join(dir,'tests/migration/audit4g4c/retirement')).split(String.fromCharCode(92)).join('/');writeFileSync(file,`import {retirementResponse} from ${JSON.stringify(importPath)};\nexport const dynamic='force-dynamic';\nexport const runtime='nodejs';\n`+['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS'].map(method=>`export function ${method}(request:Request){return retirementResponse(${JSON.stringify(path)},request);}`).join('\n')+'\n');}
  const matcher='/((?!(?:'+paths.map(p=>p.slice(1)).join('|')+')/?$|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)';
  const proxy=join(dir,'proxy.ts');writeFileSync(proxy,readFileSync(proxy,'utf8').replace(/matcher: \[.*\]/,`matcher: [${JSON.stringify(matcher)}]`));
  // Prevent framework body-preserving trailing-slash redirects in the simulation.
  const config=join(dir,'next.config.ts');writeFileSync(config,readFileSync(config,'utf8').replace('poweredByHeader: false,','poweredByHeader: false, skipTrailingSlashRedirect: true,'));
  const server=join(dir,'tests/migration/audit4g3/next-server.cjs');writeFileSync(server,readFileSync(server,'utf8').replace("if(u.pathname==='/auth/v1/user')return Response.json(user);","if(u.pathname==='/auth/v1/user'){effects.push({table:'auth-verifier',method:'GET'});return Response.json(user);}"));
  const script=join(dir,'scripts/audit4g4a/build-inspect.mjs');let text=readFileSync(script,'utf8');
  const simulate=String.raw`
 const {legacyPaths,legacyMethods}=await import('../../tests/migration/audit4g4c/retirement.ts');
 const retired=[];child.send({command:'state'});const beforeRetirement=await event('state');
 async function retiredRequest(path,method,session,body='',declared=Buffer.byteLength(body)) {return new Promise((resolve,reject)=>{let data='';const s=net.connect({host:'127.0.0.1',port});s.setTimeout(10000,()=>s.destroy(Error('Retirement Next deadline')));s.on('data',b=>data+=b);s.once('error',reject);s.once('end',()=>resolve(data));s.once('connect',()=>s.write(method+' '+path+' HTTP/1.1\r\nHost: 127.0.0.1:'+port+'\r\nConnection: close\r\n'+(session?'Cookie: '+cookie+'\r\n':'')+'Content-Type: application/json\r\nContent-Length: '+declared+'\r\n\r\n'+body));});}
 for(const path of legacyPaths){for(const method of ['GET','POST','PATCH','DELETE','PUT','HEAD','OPTIONS'])for(const session of [false,true]){
  const text=await retiredRequest(path,method,session,method==='POST'?'{invalid synthetic_case':'');const status=Number(text.split(' ')[1]);const expected=method==='HEAD'?410:method==='OPTIONS'?204:legacyMethods[path].includes(method)?410:405;assert.equal(status,expected,path+' '+method);assert.match(text,/cache-control: no-store/i);assert.ok(!/\r\nlocation:|\r\nset-cookie:/i.test(text));assert.ok(!text.includes('synthetic_case'));retired.push({path,method,sessionCookie:session,status,markerInResponse:false});
 }const method=legacyMethods[path].find(m=>m!=='GET')||'GET';for(const suffix of ['', '/']){const text=await retiredRequest(path+suffix,method,true,'partial',2*1024*1024);assert.equal(Number(text.split(' ')[1]),410);assert.ok(!/\r\nlocation:/i.test(text));retired.push({path,suffix,method,case:'oversized-declared-partial',status:410});}}
 child.send({command:'state'});const afterRetirement=await event('state');assert.deepEqual(afterRetirement.effects,beforeRetirement.effects);assert.equal(afterRetirement.unexpected,0);
 writeFileSync('docs/azure-migration/audit-4g4c/future-next-retirement.json',JSON.stringify({simulationOnly:true,activeRoutesModified:false,framework:'Actual production Next in disposable retirement copy',records:retired,authDatabaseEffects:0,unexpectedDependencies:0,rawContentPersisted:false},null,2)+'\n');
 `;
  if(!text.includes(' const observations=[];'))throw Error('Historical build fixture changed.');
  text=text.replace(' const observations=[];',simulate+'\n const observations=[];');writeFileSync(script,text);
 }
 const env={PATH:process.env.PATH,HOME:process.env.HOME,NODE_ENV:'test',MOCK_AI:'true',GIT_WORK_TREE:dir,BECQUEREL_BROWSER_TEST_MODULE:process.env.BECQUEREL_BROWSER_TEST_MODULE};
 process.stdout.write(execFileSync(process.execPath,['--import','tsx','scripts/audit4g4a/build-inspect.mjs'],{cwd:dir,env,encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024}));
 if(process.argv.includes('--retirement-build'))copyFileSync(join(dir,'docs/azure-migration/audit-4g4c/future-next-retirement.json'),join(root,'docs/azure-migration/audit-4g4c/future-next-retirement.json'));
 for(const [old,name]of [['build-runtime-evidence.json','navigation-runtime-evidence.json'],['browser-network-evidence.json','navigation-browser-evidence.json']])copyFileSync(join(dir,'docs/azure-migration/audit-4g4a',old),join(root,'docs/azure-migration/audit-4g4c',process.argv.includes('--retirement-build')?'future-'+name:name));
}finally{rmSync(dir,{recursive:true,force:true});}
