import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,symlinkSync,rmSync,mkdirSync,copyFileSync,readFileSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
if(!process.argv.includes('--historical')){
 const dir=mkdtempSync('/tmp/becquerel-2a7-current-');
 try{
  for(const p of execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{encoding:'utf8'}).split('\0').filter(Boolean)){mkdirSync(dirname(join(dir,p)),{recursive:true});copyFileSync(p,join(dir,p));}
  writeFileSync(join(dir,'.git'),'gitdir: '+execFileSync('git',['rev-parse','--absolute-git-dir'],{encoding:'utf8'}).trim()+'\n');symlinkSync(resolve('node_modules'),join(dir,'node_modules'),'dir');
  const env={PATH:process.env.PATH,HOME:process.env.HOME,NODE_ENV:'test',MOCK_AI:'true',GIT_WORK_TREE:dir,BECQUEREL_BROWSER_TEST_MODULE:process.env.BECQUEREL_BROWSER_TEST_MODULE};

  // Only the synthetic wire reply changes in the disposable historical Next fixture.
  const fixture=join(dir,'tests/migration/audit4g4a/next-browser.ts');let text=readFileSync(fixture,'utf8');const before='await route.fulfill({json:reply});';
  if(!text.includes(before))throw Error('Historical reply fixture changed.');
  text=text.replace(before,"await route.fulfill(['/api/review','/api/impression'].includes(u.pathname)?{contentType:'application/vnd.becquerel.clinical.v1+ndjson',body:JSON.stringify({v:1,type:'result',data:reply})+'\\n'}:{json:reply});");writeFileSync(fixture,text);
  const buildScript=join(dir,'scripts/audit4g4a/build-inspect.mjs');writeFileSync(buildScript,readFileSync(buildScript,'utf8').replace("(build.stderr||build.error||'compiler failure')","(build.stdout+'\\n'+build.stderr||build.error||'compiler failure')"));

  // Actual production action tests use synthetic Auth and never alter application source.
  const server=join(dir,'tests/migration/audit4g3/next-server.cjs');
  writeFileSync(server,readFileSync(server,'utf8').replace("if(u.origin!=='https://audit.invalid')", "if(u.hostname==='127.0.0.1'&&u.pathname==='/'&&req.method==='GET'&&req.headers.get('rsc')==='1')return new Response(null,{status:204});if(u.origin!=='https://audit.invalid')").replace("if(u.pathname==='/auth/v1/user')", "if(u.pathname==='/auth/v1/logout'){effects.push({table:'auth-logout',method:req.method});return new Response(null,{status:204});}\n if(u.pathname==='/auth/v1/user')"));
  let buildText=readFileSync(buildScript,'utf8');
  if(!buildText.includes(' const observations=[];'))throw Error('Historical action injection point changed.');
  buildText=buildText.replace(' const observations=[];'," const {actions}=await import('../../tests/migration/dependency/next-actions.mjs');await actions({port,cookie,child,event,request});\n assert.ok(!diagnostics.includes('synthetic_action_private_marker'));\n const observations=[];");
  writeFileSync(buildScript,buildText);
  process.stdout.write(execFileSync(process.execPath,['scripts/audit4g4c/navigation.mjs'],{cwd:dir,env,encoding:'utf8',timeout:240000,maxBuffer:8*1024*1024}));
  for(const name of ['navigation-runtime-evidence.json','navigation-browser-evidence.json'])copyFileSync(join(dir,'docs/azure-migration/audit-4g4c',name),'/tmp/2a7-'+name);
 }finally{rmSync(dir,{recursive:true,force:true});}
}else{
 const base='6c6368fc820bf906dc22e28295fc2ad5e542f10d',dir=mkdtempSync('/tmp/becquerel-2a7-historical-');
 try{
  execFileSync('tar',['-x','-C',dir],{input:execFileSync('git',['archive',base],{maxBuffer:64*1024*1024})});
  // Nested historical tests intentionally create their own environments. Give them
  // a private default index as well, so dropping GIT_INDEX_FILE cannot select live sources.
  const objects=resolve(execFileSync('git',['rev-parse','--git-path','objects'],{encoding:'utf8'}).trim());
  execFileSync('git',['init',dir],{stdio:'ignore'});
  mkdirSync(join(dir,'.git/objects/info'),{recursive:true});
  writeFileSync(join(dir,'.git/objects/info/alternates'),objects+'\n');
  symlinkSync(resolve('node_modules'),join(dir,'node_modules'),'dir');
  const env={PATH:process.env.PATH,HOME:process.env.HOME,NODE_ENV:'test',MOCK_AI:'true',GIT_WORK_TREE:dir};
  execFileSync('git',['read-tree',base],{cwd:dir,env});
  process.stdout.write(execFileSync(process.execPath,['scripts/migration-primary-stream-fingerprints.mjs'],{cwd:dir,env,encoding:'utf8'}));
  process.stdout.write(execFileSync(process.execPath,['--import','tsx','--test','tests/migration/primary-stream-integrity.test.ts'],{cwd:dir,env,encoding:'utf8',timeout:90000,maxBuffer:4*1024*1024}));
 }finally{rmSync(dir,{recursive:true,force:true});}
}
