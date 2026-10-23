// Execute preserved historical tools and current production Next/Chrome checks in
// disposable copies. Never rewrite historical repository evidence or assertions.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,copyFileSync,readFileSync,writeFileSync,symlinkSync,rmSync} from 'node:fs';
import {join,dirname,resolve} from 'node:path';import {tmpdir} from 'node:os';
const root=process.cwd(),dir=mkdtempSync(join(tmpdir(),'becquerel-2a6-validation-')),historical=process.argv.includes('--historical'),base='622d468df6bac6c936e56bb7589aa06acf37b61a',index=dir+'.index';
try{
 if(historical)execFileSync('tar',['-x','-C',dir],{input:execFileSync('git',['archive',base],{maxBuffer:64*1024*1024})});
 else for(const p of execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{encoding:'utf8'}).split('\0').filter(Boolean)){mkdirSync(dirname(join(dir,p)),{recursive:true});copyFileSync(p,join(dir,p));}
 writeFileSync(join(dir,'.git'),'gitdir: '+execFileSync('git',['rev-parse','--absolute-git-dir'],{encoding:'utf8'}).trim()+'\n');symlinkSync(resolve('node_modules'),join(dir,'node_modules'),'dir');
 const env={PATH:process.env.PATH,HOME:process.env.HOME,NODE_ENV:'test',MOCK_AI:'true',GIT_WORK_TREE:dir,BECQUEREL_BROWSER_TEST_MODULE:process.env.BECQUEREL_BROWSER_TEST_MODULE};
 if(historical){env.GIT_INDEX_FILE=index;execFileSync('git',['read-tree',base],{cwd:dir,env});for(const script of ['scripts/audit4g4c/checkpoint.mjs','scripts/audit4g4c/historical.mjs'])process.stdout.write(execFileSync(process.execPath,[script],{cwd:dir,env,encoding:'utf8',timeout:90000}));}
 else{
  // Only the synthetic wire reply changes in the disposable historical Next fixture.
  const fixture=join(dir,'tests/migration/audit4g4a/next-browser.ts');let text=readFileSync(fixture,'utf8');const before='await route.fulfill({json:reply});';
  if(!text.includes(before))throw Error('Historical reply fixture changed.');
  text=text.replace(before,"await route.fulfill(['/api/review','/api/impression'].includes(u.pathname)?{contentType:'application/vnd.becquerel.clinical.v1+ndjson',body:JSON.stringify({v:1,type:'result',data:reply})+'\\n'}:{json:reply});");writeFileSync(fixture,text);
  const buildScript=join(dir,'scripts/audit4g4a/build-inspect.mjs');writeFileSync(buildScript,readFileSync(buildScript,'utf8').replace("(build.stderr||build.error||'compiler failure')","(build.stdout+'\\n'+build.stderr||build.error||'compiler failure')"));
  process.stdout.write(execFileSync(process.execPath,['scripts/audit4g4c/navigation.mjs'],{cwd:dir,env,encoding:'utf8',timeout:240000,maxBuffer:8*1024*1024}));
  for(const name of ['navigation-runtime-evidence.json','navigation-browser-evidence.json'])copyFileSync(join(dir,'docs/azure-migration/audit-4g4c',name),'/tmp/2a6-'+name);
 }
}finally{rmSync(dir,{recursive:true,force:true});rmSync(index,{force:true});}
