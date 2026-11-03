import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {comparePrimaryStream}=createRequire(import.meta.url)('../../scripts/migration-primary-stream-fingerprints.mjs');
test('Task 2A.6 exact additive guard rejects frozen clinical/auth/SQL/pricing/Becqi/legacy drift and extra exceptions',()=>{
 const delta=JSON.parse(readFileSync('docs/azure-migration/task2a6-primary-stream-fingerprints.json','utf8')).files;
 const frozen=['lib/ai/review.ts','lib/ai/impression.ts','lib/ai/prompts/reviewPrompt.ts','lib/ai/schemas/review.ts','lib/auth/bearer-user.ts','lib/second-look/phase1.ts','supabase/clinical.sql','lib/member-analytics/tracking.ts','lib/member-analytics/cost.ts','lib/becqi/execution.ts','app/api/review/route.ts','proxy.ts'];
 const expected={...delta,...Object.fromEntries(frozen.map(p=>[p,'frozen']))};assert.deepEqual(comparePrimaryStream(expected,delta,expected),[]);
 for(const p of [...frozen,'lib/unapproved.ts'])assert.deepEqual(comparePrimaryStream(expected,delta,{...expected,[p]:'drift'}),[p]);
 assert.throws(()=>comparePrimaryStream(expected,{...delta,'lib/ai/review.ts':'drift'},expected),/Unapproved/);
});

test('Original readiness checkpoint and historical chain remain executable at immutable 622d468', {timeout:90000},()=>{
 const {execFileSync}=createRequire(import.meta.url)('node:child_process');
 const output=execFileSync(process.execPath,['scripts/task2a6-validation.mjs','--historical'],{encoding:'utf8',timeout:80000});
 assert.match(output,/Readiness checkpoint: 524 baseline paths/);
 assert.match(output,/Audit checkpoint: 344 unchanged/);
});

test('Actual additive checker rejects protected-file, historical-manifest and exception mutations in disposable copies', {timeout:60000},()=>{
 const {execFileSync,spawnSync}=createRequire(import.meta.url)('node:child_process');
 const {mkdtempSync,mkdirSync,copyFileSync,writeFileSync,rmSync}=createRequire(import.meta.url)('node:fs');
 const {join,dirname}=createRequire(import.meta.url)('node:path');
 const {createHash}=createRequire(import.meta.url)('node:crypto');
 const dir=mkdtempSync('/tmp/becquerel-2a7-negative-'),records:{path:string;rejected:boolean}[]=[];
 try{
  const paths=execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{encoding:'utf8'}).split('\0').filter(Boolean);
  for(const p of paths){mkdirSync(dirname(join(dir,p)),{recursive:true});copyFileSync(p,join(dir,p));}
  writeFileSync(join(dir,'.git'),'gitdir: '+execFileSync('git',['rev-parse','--absolute-git-dir'],{encoding:'utf8'}).trim()+'\n');
  const env={PATH:process.env.PATH,HOME:process.env.HOME,GIT_WORK_TREE:dir};
  const run=()=>spawnSync(process.execPath,['scripts/migration-cancellation-fingerprints.mjs'],{cwd:dir,env,encoding:'utf8',timeout:10000});
  assert.equal(run().status,0,'Exact unmodified disposable copy must pass.');
  for(const p of ['backend/src/clinical/body.ts','package.json','package-lock.json','backend/src/clinical/primary-stream.ts','lib/clinical/stream-contract.ts','lib/clinical/stream-client.ts','lib/clinical/browser-transport.ts','lib/ai/prompts/reviewPrompt.ts','lib/ai/prompts/impressionPrompt.ts','lib/ai/review.ts','lib/ai/impression.ts','lib/ai/schemas/review.ts','lib/ai/schemas/impression.ts','lib/auth/bearer-user.ts','supabase/migrations/20261021160000_second_look_atomic_persistence.sql','lib/member-analytics/tracking.ts','lib/member-analytics/cost.ts','app/api/review/route.ts','app/api/impression/route.ts','lib/becqi/execution.ts','lib/learn/seedRepository.ts','backend/src/app.ts','docs/azure-migration/source-fingerprints.json','docs/azure-migration/audit-4g4c/source-checkpoint.json']){
   const file=join(dir,p),old=readFileSync(file);writeFileSync(file,Buffer.concat([old,Buffer.from('\n// synthetic mutation\n')]));
   const result=run();records.push({path:p,rejected:result.status!==0});assert.notEqual(result.status,0,p);writeFileSync(file,old);
  }
  const extra=join(dir,'lib/unapproved-primary-stream.ts');writeFileSync(extra,'export const unapproved=true;\n');assert.notEqual(run().status,0);rmSync(extra);
  for(const name of ['task2a6-primary-stream-fingerprints.json','task2a7-dependency-fingerprints.json','task2b3a-body-transport-fingerprints.json','task2b3b-cancellation-fingerprints.json']){
   const manifest=join(dir,'docs/azure-migration/'+name),old=readFileSync(manifest),value=JSON.parse(old.toString());
   value.files['lib/ai/review.ts']=createHash('sha256').update(readFileSync(join(dir,'lib/ai/review.ts'))).digest('hex');writeFileSync(manifest,JSON.stringify(value));assert.notEqual(run().status,0,'Adding a frozen model to exceptions must fail: '+name);writeFileSync(manifest,old);
  }
  assert.equal(run().status,0,'All mutations restored.');writeFileSync('/tmp/2a7-negative-mutations.json',JSON.stringify({records,unexpectedFileRejected:true,widenedExceptionRejected:true,repositorySourcesMutated:false},null,2)+'\n');
 }finally{rmSync(dir,{recursive:true,force:true});}
});
