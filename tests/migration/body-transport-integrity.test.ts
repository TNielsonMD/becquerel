import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,mkdirSync,writeFileSync,symlinkSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {createRequire} from 'node:module';
const {base,approved,compareBodyTransport}=createRequire(import.meta.url)('../../scripts/migration-body-transport-fingerprints.mjs');
test('Exact transport allowance rejects extra exceptions, missing paths, and transport drift',()=>{
 const delta=JSON.parse(readFileSync('docs/azure-migration/task2b3a-body-transport-fingerprints.json','utf8')).files;
 assert.deepEqual(Object.keys(delta).sort(),approved);
 const expected={...delta,'lib/ai/review.ts':'frozen'};assert.deepEqual(compareBodyTransport(expected,delta,expected),[]);
 for(const p of [...approved,'lib/ai/review.ts','unapproved.ts'])assert.deepEqual(compareBodyTransport(expected,delta,{...expected,[p]:'changed'}),[p]);
 const missing={...expected};delete missing['backend/src/clinical/body.ts'];assert.deepEqual(compareBodyTransport(expected,delta,missing),['backend/src/clinical/body.ts']);
 assert.throws(()=>compareBodyTransport(expected,{...delta,'lib/auth/bearer-user.ts':'allowed'},expected),/Unapproved/);
});
test('Original 2B.1 guard and executable historical negative assertions pass unchanged at 1a7ec87',{timeout:180000},()=>{
 const dir=mkdtempSync('/tmp/becquerel-2b3a-history-');
 try{
  execFileSync('tar',['-x','-C',dir],{input:execFileSync('git',['archive',base],{maxBuffer:64*1024*1024})});
  const objects=resolve(execFileSync('git',['rev-parse','--git-path','objects'],{encoding:'utf8'}).trim());
  execFileSync('git',['init',dir],{stdio:'ignore'});mkdirSync(join(dir,'.git/objects/info'),{recursive:true});writeFileSync(join(dir,'.git/objects/info/alternates'),objects+'\n');symlinkSync(resolve('node_modules'),join(dir,'node_modules'),'dir');
  const env:NodeJS.ProcessEnv={PATH:process.env.PATH,HOME:process.env.HOME,NODE_ENV:'test',MOCK_AI:'true'};execFileSync('git',['read-tree',base],{cwd:dir,env});
  assert.match(execFileSync(process.execPath,['scripts/migration-staging-permissions-fingerprints.mjs'],{cwd:dir,env,encoding:'utf8'}),/Task 2B.1 checkpoint/);
  const out=execFileSync(process.execPath,['--import','tsx','--test','tests/migration/staging-permissions-integrity.test.ts','tests/migration/primary-stream-integrity.test.ts'],{cwd:dir,env,encoding:'utf8',timeout:160000,maxBuffer:4*1024*1024});
  assert.match(out,/(?:# |ℹ )pass 6/);assert.match(out,/(?:# |ℹ )fail 0/);assert.match(out,/(?:# |ℹ )skipped 0/);assert.match(out,/(?:# |ℹ )todo 0/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
