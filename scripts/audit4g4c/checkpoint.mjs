import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const base='aa3b5255479d88ad501b6681b8215dadb3bb8d8e',file='docs/azure-migration/audit-4g4c/source-checkpoint.json';
const approved=[
 'scripts/audit4g4c/checkpoint.mjs','scripts/audit4g4c/historical.mjs','scripts/audit4g4c/navigation.mjs',
 'tests/migration/audit4g4c/retirement.ts','tests/migration/audit4g4c/compatibility.ts','tests/migration/audit4g4c/http.ts','tests/migration/audit4g4c/compatibility-entry.tsx',
 'tests/migration/cutover-readiness.test.ts','tests/migration/cutover-compatibility-browser.test.ts','tests/migration/legacy-compatibility.test.ts',
 'tests/migration/becqi-backend.test.ts','tests/migration/backend/compiled-becqi-fixture.cjs',
 'tests/migration/boundary-guard.test.ts','tests/migration/boundary-audit.test.ts','tests/migration/security-hardening.test.ts',
].sort();
const hash=b=>createHash('sha256').update(b).digest('hex');
export function compareReadiness(expected,delta,current){
 if(JSON.stringify(Object.keys(delta).sort())!==JSON.stringify(approved))throw Error('Unapproved readiness delta.');
 const target={...expected,...delta};return [...new Set([...Object.keys(target),...Object.keys(current)])].filter(p=>target[p]!==current[p]).sort();
}
export function check(){
 const baseline=execFileSync('git',['ls-tree','-r','--name-only',base],{encoding:'utf8'}).trim().split('\n');
 const frozen=baseline.filter(p=>!p.startsWith('docs/'));
 const expected=Object.fromEntries(frozen.map(p=>[p,hash(execFileSync('git',['show',base+':'+p],{maxBuffer:64*1024*1024}))]));
 const paths=execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{encoding:'utf8'}).split('\0').filter(p=>p&&!p.startsWith('docs/'));
 const current=Object.fromEntries(paths.map(p=>[p,hash(readFileSync(p))]));
 // Freeze ALL previous audit evidence/checkpoints, not a re-baselined replacement.
 const historical=baseline.filter(p=>p.startsWith('docs/')&&(p.endsWith('fingerprints.json')||/\/audit-4g(?:3|4a|4b)\//.test(p))&&!p.endsWith('/findings.json'));
 for(const p of historical)if(hash(readFileSync(p))!==hash(execFileSync('git',['show',base+':'+p],{maxBuffer:64*1024*1024})))throw Error('Historical artifact changed: '+p);
 const old=JSON.parse(execFileSync('git',['show',base+':docs/azure-migration/audit-4g3/findings.json'],{encoding:'utf8'}));
 const {task4g4cReadiness,...preserved}=JSON.parse(readFileSync('docs/azure-migration/audit-4g3/findings.json'));
 if(JSON.stringify(old)!==JSON.stringify(preserved))throw Error('Historical findings changed.');
 const delta=Object.fromEntries(approved.map(p=>[p,current[p]]));
 if(process.argv.includes('--seal')){const drift=compareReadiness(expected,delta,current);if(drift.length)throw Error('Unapproved source: '+drift.join(','));writeFileSync(file,JSON.stringify({base,approved:delta,historical:historical.map(p=>({path:p,sha256:hash(readFileSync(p))}))},null,2)+'\n');}
 const saved=JSON.parse(readFileSync(file)),drift=compareReadiness(expected,saved.approved,current);if(drift.length)throw Error('Readiness drift: '+drift.join(','));
 console.log(`Readiness checkpoint: ${frozen.length} baseline paths; ${approved.length} exact test/tool paths; zero production changes; ${historical.length} historical artifacts byte preserved.`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)check();
