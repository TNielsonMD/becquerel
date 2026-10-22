import { execFileSync } from 'node:child_process';
import { mkdtempSync, symlinkSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const base='c5e2e844da79dc32b4e75dd0f443c1c9ce90c8da',dir=mkdtempSync(join(tmpdir(),'becquerel-4g3-history-'));
try {
 const archive=execFileSync('git',['archive',base],{maxBuffer:64*1024*1024});
 execFileSync('tar',['-x','-C',dir],{input:archive});
 // Original guards consult Git history, while every inspected source byte is from the checkpoint.
 writeFileSync(join(dir,'.git'),'gitdir: '+execFileSync('git',['rev-parse','--absolute-git-dir'],{encoding:'utf8'}).trim()+'\n');
 symlinkSync(resolve('node_modules'),join(dir,'node_modules'),'dir');
 // Guard Git diffs are evaluated with an isolated index for the original checkpoint.
 const index=dir+'.index'; const env={...process.env,GIT_INDEX_FILE:index,GIT_WORK_TREE:dir};
 execFileSync('git',['read-tree',base],{cwd:dir,env});
 for(const script of ['scripts/migration-pricing-fingerprints.mjs','scripts/audit4g3/checkpoint.mjs'])process.stdout.write(execFileSync(process.execPath,[script],{cwd:dir,env,encoding:'utf8'}));
} finally { rmSync(dir,{recursive:true,force:true}); rmSync(dir+'.index',{force:true}); }
