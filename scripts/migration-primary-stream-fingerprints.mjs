import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
export const base='622d468df6bac6c936e56bb7589aa06acf37b61a';
export const approved=[
 'backend/src/app.ts','backend/src/primary-cors.ts','backend/src/routes/review.ts','backend/src/routes/impression.ts','backend/src/clinical/primary-stream.ts',
 'lib/clinical/browser-transport.ts','lib/clinical/response-contract.ts','lib/clinical/stream-contract.ts','lib/clinical/stream-client.ts',
 'scripts/migration-offline.mjs','scripts/migration-primary-stream-fingerprints.mjs','scripts/task2a6-validation.mjs',
 'tests/migration/boundary-audit-browser.test.ts','tests/migration/primary-stream.test.ts','tests/migration/primary-stream-backend.test.ts','tests/migration/primary-stream-integrity.test.ts','tests/migration/primary-stream-browser.test.ts',
 'tests/migration/helpers/primary-stream-http.ts','tests/migration/primary-browser.test.ts','tests/migration/primary-backend.test.ts','tests/migration/backend/raw-http.ts',
 'tests/migration/boundary-guard.test.ts','tests/migration/boundary-audit.test.ts','tests/migration/security-hardening.test.ts','tests/migration/cutover-readiness.test.ts',
 'tests/migration/primary-source.test.ts','tests/migration/fixtures/known-browser-calls.json',
].sort();
const hash=x=>createHash('sha256').update(x).digest('hex');
const blob=x=>createHash('sha1').update('blob '+x.length+'\0').update(x).digest('hex');
export function comparePrimaryStream(expected,delta,current){
 if(JSON.stringify(Object.keys(delta).sort())!==JSON.stringify(approved))throw Error('Unapproved primary streaming delta.');
 const target={...expected,...delta};return [...new Set([...Object.keys(target),...Object.keys(current)])].filter(p=>target[p]!==current[p]).sort();
}
export function check(){
 const tree=execFileSync('git',['ls-tree','-r',base],{encoding:'utf8'}).trim().split('\n').map(line=>{const [meta,path]=line.split('\t');return[path,meta.split(' ')[2]];});
 const expected=Object.fromEntries(tree.filter(([p])=>!p.startsWith('docs/')));
 const paths=execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{encoding:'utf8'}).split('\0').filter(p=>p&&!p.startsWith('docs/'));
 const current=Object.fromEntries(paths.map(p=>[p,blob(readFileSync(p))]));
 // All historical documentation/evidence/manifests are immutable, including 4G.4C.
 for(const [path,id]of tree.filter(([p])=>p.startsWith('docs/')))if(blob(readFileSync(path))!==id)throw Error('Historical document changed: '+path);
 const manifest='docs/azure-migration/task2a6-primary-stream-fingerprints.json';
 if(process.argv.includes('--seal')){
  const delta=Object.fromEntries(approved.map(p=>[p,current[p]]));
  const drift=comparePrimaryStream(expected,delta,current);if(drift.length)throw Error('Unapproved source: '+drift.join(','));
  writeFileSync(manifest,JSON.stringify({base,files:Object.fromEntries(approved.map(p=>[p,hash(readFileSync(p))]))},null,2)+'\n');
 }
 const saved=JSON.parse(readFileSync(manifest));if(saved.base!==base)throw Error('Changed baseline.');
 for(const [p,h]of Object.entries(saved.files))if(hash(readFileSync(p))!==h)throw Error('Approved file drift: '+p);
 const delta=Object.fromEntries(Object.keys(saved.files).map(p=>[p,current[p]]));
 const drift=comparePrimaryStream(expected,delta,current);if(drift.length)throw Error('Primary streaming drift: '+drift.join(','));
 console.log(`Task 2A.6 checkpoint: ${Object.keys(expected).length} baseline paths; ${approved.length} exact transport/test/tool paths; ALL historical documents/manifests preserved.`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)check();
