import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
export const base='6650c440a5fa4e26f8f0177c77ef00639f8fa345';
export const approved=["backend/build.mjs", "backend/src/app.ts", "backend/src/clinical/accounting.ts", "backend/src/lifecycle.ts", "backend/src/routes/impression.ts", "backend/src/routes/learn.ts", "backend/src/routes/review.ts", "docs/azure-migration/task2b3b-cancellation-accounting.md", "scripts/migration-cancellation-fingerprints.mjs", "scripts/migration-offline.mjs", "tests/migration/boundary-audit.test.ts", "tests/migration/boundary-guard.test.ts", "tests/migration/cancellation-accounting-backend.test.ts", "tests/migration/cancellation-integrity.test.ts", "tests/migration/cutover-readiness.test.ts", "tests/migration/impression-backend.test.ts", "tests/migration/learn-backend.test.ts", "tests/migration/primary-source.test.ts", "tests/migration/primary-stream-backend.test.ts", "tests/migration/primary-stream-integrity.test.ts", "tests/migration/review-backend.test.ts", "tests/migration/security-hardening.test.ts", "tests/migration/staging-permissions-integrity.test.ts"];
const manifest='docs/azure-migration/task2b3b-cancellation-fingerprints.json';
const sha=x=>createHash('sha256').update(x).digest('hex');
const blob=x=>createHash('sha1').update('blob '+x.length+'\0').update(x).digest('hex');
export function compareCancellation(expected,delta,current){
 if(JSON.stringify(Object.keys(delta).sort())!==JSON.stringify(approved))throw Error('Unapproved cancellation delta.');
 const target={...expected,...delta};return [...new Set([...Object.keys(target),...Object.keys(current)])].filter(p=>target[p]!==current[p]).sort();
}
export function check(){
 const tree=execFileSync('git',['ls-tree','-r',base],{encoding:'utf8'}).trim().split('\n').map(line=>{const [meta,path]=line.split('\t');return[path,meta.split(' ')[2]];});
 // Include every historical document and manifest; only this new manifest is outside its own hash set.
 const expected=Object.fromEntries(tree);
 const paths=execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{encoding:'utf8'}).split('\0').filter(p=>p&&p!==manifest);
 const current=Object.fromEntries(paths.map(p=>[p,blob(readFileSync(p))]));
 if(process.argv.includes('--seal')){
  const delta=Object.fromEntries(approved.map(p=>[p,current[p]]));
  const drift=compareCancellation(expected,delta,current);if(drift.length)throw Error('Unapproved source: '+drift.join(','));
  writeFileSync(manifest,JSON.stringify({base,files:Object.fromEntries(approved.map(p=>[p,sha(readFileSync(p))]))},null,2)+'\n');
 }
 const saved=JSON.parse(readFileSync(manifest));
 if(saved.base!==base)throw Error('Changed cancellation baseline.');
 compareCancellation(expected,saved.files,current);
 for(const [p,h]of Object.entries(saved.files))if(sha(readFileSync(p))!==h)throw Error('Approved file drift: '+p);
 const delta=Object.fromEntries(Object.keys(saved.files).map(p=>[p,current[p]]));
 const drift=compareCancellation(expected,delta,current);if(drift.length)throw Error('Cancellation drift: '+drift.join(','));
 console.log(`Task 2B.3B checkpoint: ${tree.length} frozen baseline paths; ${approved.length} exact additive paths; all historical evidence preserved.`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)check();
