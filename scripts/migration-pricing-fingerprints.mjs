import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const allowed=['app/api/developer/model-pricing/route.ts','backend/src/app.ts','backend/src/routes/privileged.ts','components/DeveloperAnalyticsWorkspace.tsx','components/MemberAnalyticsList.tsx','components/ModelPricingForm.tsx','lib/developer-database/browser-transport.ts','lib/developer-database/privileged-contracts.ts','lib/member-analytics/model-pricing-contract.ts','lib/member-analytics/model-pricing-service.ts','scripts/migration-destinations.ts','scripts/migration-frontend-build.mjs','scripts/migration-offline.mjs','tests/migration/fixtures/known-browser-calls.json','scripts/migration-pricing-fingerprints.mjs'];
const historical=['source-fingerprints.json','task3-auth-fingerprints.json','task4a-backend-fingerprints.json','task4a1-cancellation-fingerprints.json','task4b-impression-fingerprints.json','task4c-review-fingerprints.json','task4c1-operation-fingerprints.json','task4c2-transaction-fingerprints.json','task4d-auth-performance-fingerprints.json','task4e1a-learn-fingerprints.json','task4e2-ssr-fingerprints.json','task4e3-saved-resources-fingerprints.json','task4e4-supporting-fingerprints.json','task4e5-privileged-fingerprints.json','task4e6-analytics-fingerprints.json','task4f-becqi-fingerprints.json','task4g1-primary-fingerprints.json'];
const hash=x=>createHash('sha256').update(x).digest('hex');
export function comparePricingSources(expected,delta,current){
 if(JSON.stringify(Object.keys(delta.files).sort())!==JSON.stringify([...allowed].sort()))throw Error('Unexpected Pricing source delta.');
 const approved={...expected,...delta.files};
 return [...new Set([...Object.keys(approved),...Object.keys(current)])].filter(path=>approved[path]!==current[path]).sort();
}
export function checkPricingSources(){
 const directory='docs/azure-migration/',delta=JSON.parse(readFileSync(directory+'task4g2-pricing-fingerprints.json'));
 if(delta.baseCommit!=='29e8482e176a0c9143f0e9b034218c2a8b2601ea')throw Error('Unexpected pricing base.');
 if(JSON.stringify(Object.keys(delta.historicalManifests).sort())!==JSON.stringify([...historical].sort()))throw Error('Unexpected historical manifests.');
 const manifests=historical.map(name=>{const bytes=readFileSync(directory+name);if(hash(bytes)!==delta.historicalManifests[name])throw Error('Historical manifest changed: '+name);return JSON.parse(bytes);});
 const expected=Object.assign({},...manifests.map(m=>m.files));
 for(const [path,sha]of Object.entries(manifests[13].historicalFixtures))if(hash(readFileSync(path))!==sha)throw Error('Historical fixture changed: '+path);
 const roots=[...new Set([...manifests[0].roots,...manifests[2].roots,...allowed.filter(path=>path.startsWith('scripts/')),...manifests.flatMap(m=>Object.keys(m.files).filter(path=>path.startsWith('scripts/'))),'tests/migration/fixtures/known-browser-calls.json','scripts/migration-pricing-fingerprints.mjs'])];
 const paths=execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z','--',...roots],{encoding:'utf8'}).split('\0').filter(Boolean);
 const current=Object.fromEntries([...new Set(paths)].map(path=>[path,hash(readFileSync(path))]));
 const changed=comparePricingSources(expected,delta,current);if(changed.length)throw Error('Task 4G.2 source comparison differs:\n'+changed.join('\n'));
 console.log(`Task 4G.2 sources match ${Object.keys(current).length} paths; seventeen historical manifests preserved; ${allowed.length} reviewed Pricing paths.`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)checkPricingSources();
