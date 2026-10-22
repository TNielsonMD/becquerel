// Run the unchanged 4G.4A real Next/Chrome harness on current bytes in a disposable
// source copy. Its historical artifact paths cannot overwrite repository evidence.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,copyFileSync,symlinkSync,writeFileSync,rmSync} from 'node:fs';
import {join,dirname,resolve} from 'node:path';
import {tmpdir} from 'node:os';
const root=process.cwd(),dir=mkdtempSync(join(tmpdir(),'becquerel-4g4b-nav-'));
try{
 const paths=execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{encoding:'utf8'}).split('\0').filter(Boolean);
 for(const p of paths){mkdirSync(dirname(join(dir,p)),{recursive:true});copyFileSync(p,join(dir,p));}
 writeFileSync(join(dir,'.git'),'gitdir: '+execFileSync('git',['rev-parse','--absolute-git-dir'],{encoding:'utf8'}).trim()+'\n');symlinkSync(resolve('node_modules'),join(dir,'node_modules'),'dir');
 const env={PATH:process.env.PATH,HOME:process.env.HOME,NODE_ENV:'test',MOCK_AI:'true',GIT_WORK_TREE:dir,BECQUEREL_BROWSER_TEST_MODULE:process.env.BECQUEREL_BROWSER_TEST_MODULE};
 process.stdout.write(execFileSync(process.execPath,['--import','tsx','scripts/audit4g4a/build-inspect.mjs'],{cwd:dir,env,encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024}));
 for(const [old,name]of [['build-runtime-evidence.json','navigation-runtime-evidence.json'],['browser-network-evidence.json','navigation-browser-evidence.json']])copyFileSync(join(dir,'docs/azure-migration/audit-4g4a',old),join(root,'docs/azure-migration/audit-4g4b',name));
}finally{rmSync(dir,{recursive:true,force:true});}
