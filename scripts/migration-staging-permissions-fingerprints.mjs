import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
export const base='7d4d70eab4c0480d4655b2c62d0012921e1dee8c';
export const sql='supabase/migrations/20261023040000_public_application_privileges.sql';
export const sqlSHA256='5b8ff23b27aad75abe258b25f40963f44d27296144a06f00b54b2a1878cf1623';
export const approved=[sql,'scripts/task2a7-validation.mjs','scripts/migration-staging-permissions-fingerprints.mjs','tests/migration/staging-permissions-integrity.test.ts','tests/migration/primary-stream-integrity.test.ts','tests/migration/boundary-guard.test.ts','tests/migration/boundary-audit.test.ts','tests/migration/security-hardening.test.ts','tests/migration/cutover-readiness.test.ts'].sort();
const manifest='docs/azure-migration/task2b1-staging-permissions-fingerprints.json';
const sha=x=>createHash('sha256').update(x).digest('hex');
const blob=x=>createHash('sha1').update('blob '+x.length+'\0').update(x).digest('hex');
export function compareStagingPermissions(expected,delta,current){
 if(JSON.stringify(Object.keys(delta).sort())!==JSON.stringify(approved))throw Error('Unapproved staging permission delta.');
 const target={...expected,...delta};return [...new Set([...Object.keys(target),...Object.keys(current)])].filter(p=>target[p]!==current[p]).sort();
}
export function check(){
 if(sha(readFileSync(sql))!==sqlSHA256)throw Error('Rehearsed SQL fingerprint mismatch.');
 const tree=execFileSync('git',['ls-tree','-r',base],{encoding:'utf8'}).trim().split('\n').map(line=>{const [meta,path]=line.split('\t');return[path,meta.split(' ')[2]];});
 // Include every historical document and manifest; only this new manifest is outside its own hash set.
 const expected=Object.fromEntries(tree);
 const paths=execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{encoding:'utf8'}).split('\0').filter(p=>p&&p!==manifest);
 const current=Object.fromEntries(paths.map(p=>[p,blob(readFileSync(p))]));
 if(process.argv.includes('--seal')){
  const delta=Object.fromEntries(approved.map(p=>[p,current[p]]));
  const drift=compareStagingPermissions(expected,delta,current);if(drift.length)throw Error('Unapproved source: '+drift.join(','));
  writeFileSync(manifest,JSON.stringify({base,sqlSHA256,files:Object.fromEntries(approved.map(p=>[p,sha(readFileSync(p))]))},null,2)+'\n');
 }
 const saved=JSON.parse(readFileSync(manifest));
 if(saved.base!==base||saved.sqlSHA256!==sqlSHA256)throw Error('Changed staging baseline or SQL pin.');
 compareStagingPermissions(expected,saved.files,current);
 for(const [p,h]of Object.entries(saved.files))if(sha(readFileSync(p))!==h)throw Error('Approved file drift: '+p);
 const delta=Object.fromEntries(Object.keys(saved.files).map(p=>[p,current[p]]));
 const drift=compareStagingPermissions(expected,delta,current);if(drift.length)throw Error('Staging permission drift: '+drift.join(','));
 console.log(`Task 2B.1 checkpoint: ${tree.length} frozen baseline paths; ${approved.length} exact additive paths; all historical evidence preserved.`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)check();
