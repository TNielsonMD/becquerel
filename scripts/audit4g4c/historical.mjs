import { execFileSync } from 'node:child_process';
import { mkdtempSync, symlinkSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const base='aa3b5255479d88ad501b6681b8215dadb3bb8d8e',dir=mkdtempSync(join(tmpdir(),'becquerel-4g4a-history-')),index=dir+'.index';
try {
 execFileSync('tar',['-x','-C',dir],{input:execFileSync('git',['archive',base],{maxBuffer:64*1024*1024})});
 writeFileSync(join(dir,'.git'),'gitdir: '+execFileSync('git',['rev-parse','--absolute-git-dir'],{encoding:'utf8'}).trim()+'\n');
 symlinkSync(resolve('node_modules'),join(dir,'node_modules'),'dir');
 const env={...process.env,GIT_INDEX_FILE:index,GIT_WORK_TREE:dir};execFileSync('git',['read-tree',base],{cwd:dir,env});
 for(const script of ['scripts/audit4g4b/checkpoint.mjs','scripts/audit4g4b/historical.mjs'])process.stdout.write(execFileSync(process.execPath,[script],{cwd:dir,env,encoding:'utf8'}));
}finally{rmSync(dir,{recursive:true,force:true});rmSync(index,{force:true});}
