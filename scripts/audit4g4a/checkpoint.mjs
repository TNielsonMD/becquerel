import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
const base='c5e2e844da79dc32b4e75dd0f443c1c9ce90c8da',manifest='docs/azure-migration/audit-4g4a/source-checkpoint.json';
const approved=[
 'app/developer/database/[section]/page.tsx','app/developer/analytics/page.tsx','app/developer/costs/page.tsx','app/developer/system/page.tsx',
 'components/WorkspaceMemory.tsx','components/PrivateNavigation.tsx','components/LearnPane.tsx','components/BecqiPanel.tsx','components/ProfileLibrary.tsx','components/DeveloperDatabase.tsx','components/DeveloperClinicalWorkspace.tsx','components/DeveloperAnalyticsWorkspace.tsx','components/DeveloperConsoleShared.tsx','components/DeveloperCosts.tsx',
 'lib/ui/transient-memory.ts','lib/ui/private-navigation.ts','lib/learn/use-browser-learn.ts',
 'tests/migration/frontend/developer-analytics-browser-entry.tsx',
 'tests/migration/saved-resources-ssr.test.ts',
 'tests/migration/frontend/privileged-render.tsx',
 'tests/migration/boundary-guard.test.ts','tests/migration/becqi-parity.test.ts','tests/migration/developer-analytics-parity.test.ts','tests/migration/frontend/developer-analytics-render.tsx',
 'tests/migration/boundary-audit.test.ts','tests/migration/boundary-audit-browser.test.ts','tests/migration/privileged-ssr.test.ts','tests/migration/frontend/privileged-browser-entry.tsx',
 'tests/migration/navigation-boundary.test.ts','tests/migration/audit4g4a/next-browser.ts',
 'scripts/audit4g4a/checkpoint.mjs','scripts/audit4g4a/historical.mjs','scripts/audit4g4a/build-inspect.mjs',
].sort();
const hash=b=>createHash('sha256').update(b).digest('hex');
export function compareNavigation(expected,delta,current){
 if(JSON.stringify(Object.keys(delta).sort())!==JSON.stringify(approved))throw Error('Unexpected navigation delta.');
 const target={...expected,...delta};return [...new Set([...Object.keys(target),...Object.keys(current)])].filter(p=>target[p]!==current[p]).sort();
}
export function check(){
 const baseline=execFileSync('git',['ls-tree','-r','--name-only',base],{encoding:'utf8'}).trim().split('\n').filter(p=>!p.startsWith('docs/'));
 const expected=Object.fromEntries(baseline.map(p=>[p,hash(execFileSync('git',['show',base+':'+p],{maxBuffer:64*1024*1024}))]));
 const paths=execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{encoding:'utf8'}).split('\0').filter(p=>p&&!p.startsWith('docs/'));
 const current=Object.fromEntries(paths.map(p=>[p,hash(readFileSync(p))]));
 const historical=execFileSync('git',['ls-tree','-r','--name-only',base,'docs/azure-migration'],{encoding:'utf8'}).trim().split('\n').filter(p=>p.endsWith('fingerprints.json')||p.includes('/audit-4g3/')&& !p.endsWith('/findings.json'));
 for(const p of historical)if(hash(readFileSync(p))!==hash(execFileSync('git',['show',base+':'+p],{maxBuffer:64*1024*1024})))throw Error('Historical evidence changed: '+p);
 const originalFindings=JSON.parse(execFileSync('git',['show',base+':docs/azure-migration/audit-4g3/findings.json'],{encoding:'utf8'}));
 const {task4g4aRemediations,...preservedFindings}=JSON.parse(readFileSync('docs/azure-migration/audit-4g3/findings.json'));
 if(JSON.stringify(originalFindings)!==JSON.stringify(preservedFindings))throw Error('Original findings were rewritten.');
 const delta=Object.fromEntries(approved.map(p=>[p,current[p]]));
 if(process.argv.includes('--seal')){const drift=compareNavigation(expected,delta,current);if(drift.length)throw Error('Unapproved source: '+drift.join(','));writeFileSync(manifest,JSON.stringify({base,approved:delta,historical:historical.map(p=>({path:p,sha256:hash(readFileSync(p))}))},null,2)+'\n');}
 const saved=JSON.parse(readFileSync(manifest)),drift=compareNavigation(expected,saved.approved,current);if(drift.length)throw Error('Navigation source drift: '+drift.join(','));
 console.log(`Navigation checkpoint: ${baseline.length} baseline paths; ${approved.length} exact approved paths; ${historical.length} historical evidence/manifests byte preserved.`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)check();
