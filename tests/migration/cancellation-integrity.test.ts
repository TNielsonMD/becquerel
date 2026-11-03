import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,mkdirSync,writeFileSync,symlinkSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {createRequire} from 'node:module';
const {base,approved,compareCancellation}=createRequire(import.meta.url)('../../scripts/migration-cancellation-fingerprints.mjs');
test('Exact cancellation allowance rejects extra exceptions, missing paths, and transport drift',()=>{
 const delta=JSON.parse(readFileSync('docs/azure-migration/task2b3b-cancellation-fingerprints.json','utf8')).files;
 assert.deepEqual(Object.keys(delta).sort(),approved);
 const expected={...delta,'lib/ai/review.ts':'frozen'};assert.deepEqual(compareCancellation(expected,delta,expected),[]);
 for(const p of [...approved,'lib/ai/review.ts','unapproved.ts'])assert.deepEqual(compareCancellation(expected,delta,{...expected,[p]:'changed'}),[p]);
 const missing={...expected};delete missing['backend/src/clinical/accounting.ts'];assert.deepEqual(compareCancellation(expected,delta,missing),['backend/src/clinical/accounting.ts']);
 assert.throws(()=>compareCancellation(expected,{...delta,'lib/auth/bearer-user.ts':'allowed'},expected),/Unapproved/);
});
test('Original 2B.3A guard and executable historical assertions pass unchanged at 6650c44',{timeout:180000},()=>{
 const dir=mkdtempSync('/tmp/becquerel-2b3b-history-');
 try{
  execFileSync('tar',['-x','-C',dir],{input:execFileSync('git',['archive',base],{maxBuffer:64*1024*1024})});
  const objects=resolve(execFileSync('git',['rev-parse','--git-path','objects'],{encoding:'utf8'}).trim());
  execFileSync('git',['init',dir],{stdio:'ignore'});mkdirSync(join(dir,'.git/objects/info'),{recursive:true});writeFileSync(join(dir,'.git/objects/info/alternates'),objects+'\n');symlinkSync(resolve('node_modules'),join(dir,'node_modules'),'dir');
  const env:NodeJS.ProcessEnv={PATH:process.env.PATH,HOME:process.env.HOME,NODE_ENV:'test',MOCK_AI:'true'};execFileSync('git',['read-tree',base],{cwd:dir,env});
  assert.match(execFileSync(process.execPath,['scripts/migration-body-transport-fingerprints.mjs'],{cwd:dir,env,encoding:'utf8'}),/Task 2B.3A checkpoint/);
  const out=execFileSync(process.execPath,['--import','tsx','--test','tests/migration/body-transport-integrity.test.ts','tests/migration/primary-stream-integrity.test.ts','tests/migration/primary-source.test.ts'],{cwd:dir,env,encoding:'utf8',timeout:160000,maxBuffer:4*1024*1024});
  assert.match(out,/(?:# |ℹ )pass 7/);assert.match(out,/(?:# |ℹ )fail 0/);assert.match(out,/(?:# |ℹ )skipped 0/);assert.match(out,/(?:# |ℹ )todo 0/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
