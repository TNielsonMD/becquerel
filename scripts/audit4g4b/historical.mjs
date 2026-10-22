import { execFileSync } from 'node:child_process';
import { mkdtempSync, symlinkSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const base='52cbf2a1bda710e112e0d9e46bda082652323f8c',dir=mkdtempSync(join(tmpdir(),'becquerel-4g4a-history-')),index=dir+'.index';
try {
 execFileSync('tar',['-x','-C',dir],{input:execFileSync('git',['archive',base],{maxBuffer:64*1024*1024})});
 writeFileSync(join(dir,'.git'),'gitdir: '+execFileSync('git',['rev-parse','--absolute-git-dir'],{encoding:'utf8'}).trim()+'\n');
 symlinkSync(resolve('node_modules'),join(dir,'node_modules'),'dir');
 const env={...process.env,GIT_INDEX_FILE:index,GIT_WORK_TREE:dir};execFileSync('git',['read-tree',base],{cwd:dir,env});
 for(const script of ['scripts/audit4g4a/checkpoint.mjs','scripts/audit4g4a/historical.mjs'])process.stdout.write(execFileSync(process.execPath,[script],{cwd:dir,env,encoding:'utf8'}));
}finally{rmSync(dir,{recursive:true,force:true});rmSync(index,{force:true});}
