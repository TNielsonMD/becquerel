import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
const base='52cbf2a1bda710e112e0d9e46bda082652323f8c',manifest='docs/azure-migration/audit-4g4b/source-checkpoint.json';
const approved=[
 "app/api/developer/second-look/route.ts",
 "app/api/radiopaedia-mappings/route.ts",
 "app/api/saved-articles/route.ts",
 "backend/src/app.ts",
 "components/BecqiMarkdown.tsx",
 "components/BecqiPanel.tsx",
 "components/DeveloperDatabase.tsx",
 "components/LearnPane.tsx",
 "components/ProfileLibrary.tsx",
 "lib/ai/client.ts",
 "lib/library/saved-resources.ts",
 "lib/second-look/phase1.ts",
 "lib/security/legacy-errors.ts",
 "lib/security/resource-link.ts",
 "scripts/audit4g4b/checkpoint.mjs",
 "scripts/audit4g4b/historical.mjs",
 "scripts/audit4g4b/navigation.mjs",
 "tests/becqi/resources.test.ts",
 "tests/migration/audit4g3/http.ts",
 "tests/migration/audit4g4b/browser-entry.tsx",
 "tests/migration/audit4g4b/http.ts",
 "tests/migration/auxiliary-routes.test.ts",
 "tests/migration/becqi-parity.test.ts",
 "tests/migration/boundary-audit-browser.test.ts",
 "tests/migration/boundary-audit.test.ts",
 "tests/migration/boundary-guard.test.ts",
 "tests/migration/primary-routes.test.ts",
 "tests/migration/review-backend.test.ts",
 "tests/migration/saved-resources-backend.test.ts",
 "tests/migration/security-hardening-browser.test.ts",
 "tests/migration/security-hardening.test.ts",
 "tests/migration/supporting-source.test.ts",
 "tests/second-look/purge.test.ts",
 "tests/second-look/taxonomy.test.ts",
 "tests/ui/revisions.test.tsx"
].sort();
const hash=b=>createHash('sha256').update(b).digest('hex');
export function compareSecurity(expected,delta,current){
 if(JSON.stringify(Object.keys(delta).sort())!==JSON.stringify(approved))throw Error('Unexpected security delta.');
 const target={...expected,...delta};return [...new Set([...Object.keys(target),...Object.keys(current)])].filter(p=>target[p]!==current[p]).sort();
}
export function check(){
 const baseline=execFileSync('git',['ls-tree','-r','--name-only',base],{encoding:'utf8'}).trim().split('\n').filter(p=>!p.startsWith('docs/'));
 const expected=Object.fromEntries(baseline.map(p=>[p,hash(execFileSync('git',['show',base+':'+p],{maxBuffer:64*1024*1024}))]));
 const paths=execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{encoding:'utf8'}).split('\0').filter(p=>p&&!p.startsWith('docs/'));
 const current=Object.fromEntries(paths.map(p=>[p,hash(readFileSync(p))]));
 const historical=execFileSync('git',['ls-tree','-r','--name-only',base,'docs/azure-migration'],{encoding:'utf8'}).trim().split('\n').filter(p=>p.endsWith('fingerprints.json')||(/\/audit-4g(?:3|4a)\//.test(p) && !p.endsWith('/findings.json')));
 for(const p of historical)if(hash(readFileSync(p))!==hash(execFileSync('git',['show',base+':'+p],{maxBuffer:64*1024*1024})))throw Error('Historical evidence changed: '+p);
 const originalFindings=JSON.parse(execFileSync('git',['show',base+':docs/azure-migration/audit-4g3/findings.json'],{encoding:'utf8'}));
 const {task4g4bRemediations,...preservedFindings}=JSON.parse(readFileSync('docs/azure-migration/audit-4g3/findings.json'));
 if(JSON.stringify(originalFindings)!==JSON.stringify(preservedFindings))throw Error('Original findings were rewritten.');
 const delta=Object.fromEntries(approved.map(p=>[p,current[p]]));
 if(process.argv.includes('--seal')){const drift=compareSecurity(expected,delta,current);if(drift.length)throw Error('Unapproved source: '+drift.join(','));writeFileSync(manifest,JSON.stringify({base,approved:delta,historical:historical.map(p=>({path:p,sha256:hash(readFileSync(p))}))},null,2)+'\n');}
 const saved=JSON.parse(readFileSync(manifest)),drift=compareSecurity(expected,saved.approved,current);if(drift.length)throw Error('Security source drift: '+drift.join(','));
 console.log(`Security checkpoint: ${baseline.length} baseline paths; ${approved.length} exact approved paths; ${historical.length} historical evidence/manifests byte preserved.`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)check();
