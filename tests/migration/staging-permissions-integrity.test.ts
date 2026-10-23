import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,mkdirSync,copyFileSync,writeFileSync,symlinkSync,rmSync} from 'node:fs';
import {execFileSync,spawnSync} from 'node:child_process';
import {join,dirname,resolve} from 'node:path';
import {createRequire} from 'node:module';
const {base,sql,sqlSHA256,compareStagingPermissions}=createRequire(import.meta.url)('../../scripts/migration-staging-permissions-fingerprints.mjs');

test('Tenant permission checkpoint permits only exact additive paths and rejects missing or widened exceptions',()=>{
 const delta=JSON.parse(readFileSync('docs/azure-migration/task2b1-staging-permissions-fingerprints.json','utf8')).files;
 const frozen={'lib/auth/bearer-user.ts':'frozen','lib/ai/prompts/reviewPrompt.ts':'frozen','supabase/clinical.sql':'frozen','lib/member-analytics/cost.ts':'frozen'};
 const expected={...frozen,...delta};assert.deepEqual(compareStagingPermissions(expected,delta,expected),[]);
 for(const p of [...Object.keys(frozen),sql,'unapproved.sql'])assert.deepEqual(compareStagingPermissions(expected,delta,{...expected,[p]:'changed'}),[p]);
 assert.throws(()=>compareStagingPermissions(expected,{...delta,'unapproved.sql':'allowed'},expected),/Unapproved/);
 const missing={...expected};delete missing[sql];assert.deepEqual(compareStagingPermissions(expected,delta,missing),[sql]);
 assert.equal(sqlSHA256,'5b8ff23b27aad75abe258b25f40963f44d27296144a06f00b54b2a1878cf1623');
});

test('Original 2A.7 guard and original executable integrity assertions pass at preserved immutable checkpoint',{timeout:140000},()=>{
 const dir=mkdtempSync('/tmp/becquerel-2b1-history-');
 try{
  execFileSync('tar',['-x','-C',dir],{input:execFileSync('git',['archive',base],{maxBuffer:64*1024*1024})});
  const objects=resolve(execFileSync('git',['rev-parse','--git-path','objects'],{encoding:'utf8'}).trim());
  execFileSync('git',['init',dir],{stdio:'ignore'});
  mkdirSync(join(dir,'.git/objects/info'),{recursive:true});
  writeFileSync(join(dir,'.git/objects/info/alternates'),objects+'\n');
  symlinkSync(resolve('node_modules'),join(dir,'node_modules'),'dir');
  const env:NodeJS.ProcessEnv={PATH:process.env.PATH,HOME:process.env.HOME,NODE_ENV:'test',MOCK_AI:'true',GIT_WORK_TREE:dir};
  execFileSync('git',['read-tree',base],{cwd:dir,env});
  assert.match(execFileSync(process.execPath,['scripts/migration-dependency-fingerprints.mjs'],{cwd:dir,env,encoding:'utf8'}),/Task 2A.7 checkpoint/);
  const out=execFileSync(process.execPath,['--import','tsx','--test','tests/migration/primary-stream-integrity.test.ts'],{cwd:dir,env,encoding:'utf8',timeout:120000,maxBuffer:4*1024*1024});
  assert.match(out,/(?:# |ℹ )pass 3/);assert.match(out,/(?:# |ℹ )fail 0/);assert.match(out,/(?:# |ℹ )skipped 0/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('Actual new guard rejects changed rehearsed SQL, historical evidence and widened new manifest in disposable copy',{timeout:30000},()=>{
 const dir=mkdtempSync('/tmp/becquerel-2b1-negative-');
 try{
  for(const p of execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{encoding:'utf8'}).split('\0').filter(Boolean)){mkdirSync(dirname(join(dir,p)),{recursive:true});copyFileSync(p,join(dir,p));}
  writeFileSync(join(dir,'.git'),'gitdir: '+execFileSync('git',['rev-parse','--absolute-git-dir'],{encoding:'utf8'}).trim()+'\n');
  const env:NodeJS.ProcessEnv={PATH:process.env.PATH,HOME:process.env.HOME,NODE_ENV:'test',GIT_WORK_TREE:dir};
  const run=()=>spawnSync(process.execPath,['scripts/migration-staging-permissions-fingerprints.mjs'],{cwd:dir,env,encoding:'utf8',timeout:10000});
  assert.equal(run().status,0);
  for(const p of [sql,'scripts/migration-dependency-fingerprints.mjs','docs/azure-migration/task2a7-dependency-fingerprints.json']){
   const file=join(dir,p),old=readFileSync(file);writeFileSync(file,Buffer.concat([old,Buffer.from('\n-- synthetic drift\n')]));assert.notEqual(run().status,0,p);writeFileSync(file,old);
  }
  const file=join(dir,'docs/azure-migration/task2b1-staging-permissions-fingerprints.json'),old=readFileSync(file),value=JSON.parse(old.toString());value.files['lib/ai/review.ts']='hidden';writeFileSync(file,JSON.stringify(value));assert.notEqual(run().status,0);writeFileSync(file,old);assert.equal(run().status,0);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
