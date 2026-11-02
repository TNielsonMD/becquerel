import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
export const base='1a7ec87e92b58918b6162f8ef4f56108206dc927';
export const approved=['backend/src/clinical/body.ts', 'scripts/migration-body-transport-fingerprints.mjs', 'scripts/migration-offline.mjs', 'tests/migration/body-transport-backend.test.ts', 'tests/migration/body-transport-integrity.test.ts', 'tests/migration/boundary-audit.test.ts', 'tests/migration/boundary-guard.test.ts', 'tests/migration/cutover-readiness.test.ts', 'tests/migration/primary-stream-integrity.test.ts', 'tests/migration/security-hardening.test.ts', 'tests/migration/staging-permissions-integrity.test.ts'];
const manifest='docs/azure-migration/task2b3a-body-transport-fingerprints.json';
const sha=x=>createHash('sha256').update(x).digest('hex');
const blob=x=>createHash('sha1').update('blob '+x.length+'\0').update(x).digest('hex');
export function compareBodyTransport(expected,delta,current){
 if(JSON.stringify(Object.keys(delta).sort())!==JSON.stringify(approved))throw Error('Unapproved body transport delta.');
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
  const drift=compareBodyTransport(expected,delta,current);if(drift.length)throw Error('Unapproved source: '+drift.join(','));
  writeFileSync(manifest,JSON.stringify({base,files:Object.fromEntries(approved.map(p=>[p,sha(readFileSync(p))]))},null,2)+'\n');
 }
 const saved=JSON.parse(readFileSync(manifest));
 if(saved.base!==base)throw Error('Changed transport baseline.');
 compareBodyTransport(expected,saved.files,current);
 for(const [p,h]of Object.entries(saved.files))if(sha(readFileSync(p))!==h)throw Error('Approved file drift: '+p);
 const delta=Object.fromEntries(Object.keys(saved.files).map(p=>[p,current[p]]));
 const drift=compareBodyTransport(expected,delta,current);if(drift.length)throw Error('Body transport drift: '+drift.join(','));
 console.log(`Task 2B.3A checkpoint: ${tree.length} frozen baseline paths; ${approved.length} exact additive paths; all historical evidence preserved.`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)check();
