import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const allowed=["backend/src/app.ts", "backend/src/routes/becqi.ts", "backend/src/streaming.ts", "components/BecqiPanel.tsx", "lib/becqi/browser-transport.ts", "lib/becqi/execution.ts", "lib/becqi/handler.ts", "lib/becqi/internal-resources.ts", "lib/becqi/rate-limit.ts", "lib/becqi/service.ts", "lib/becqi/stream-client.ts", "lib/becqi/stream-contract.ts", "lib/resources/search.ts", "scripts/migration-offline.mjs", "tests/migration/fixtures/known-browser-calls.json", "scripts/migration-becqi-fingerprints.mjs"];
const historical=["source-fingerprints.json", "task3-auth-fingerprints.json", "task4a-backend-fingerprints.json", "task4a1-cancellation-fingerprints.json", "task4b-impression-fingerprints.json", "task4c-review-fingerprints.json", "task4c1-operation-fingerprints.json", "task4c2-transaction-fingerprints.json", "task4d-auth-performance-fingerprints.json", "task4e1a-learn-fingerprints.json", "task4e2-ssr-fingerprints.json", "task4e3-saved-resources-fingerprints.json", "task4e4-supporting-fingerprints.json", "task4e5-privileged-fingerprints.json", "task4e6-analytics-fingerprints.json"];
const hash=x=>createHash('sha256').update(x).digest('hex');
export function compareBecqiSources(expected,delta,current){
 if(JSON.stringify(Object.keys(delta.files).sort())!==JSON.stringify([...allowed].sort()))throw new Error('Unexpected Becqi source delta.');
 const approved={...expected,...delta.files};
 return [...new Set([...Object.keys(approved),...Object.keys(current)])].filter(path=>approved[path]!==current[path]).sort();
}
export function checkBecqiSources(){
 const directory='docs/azure-migration/',delta=JSON.parse(readFileSync(directory+'task4f-becqi-fingerprints.json'));
 if(JSON.stringify(Object.keys(delta.historicalManifests).sort())!==JSON.stringify([...historical].sort()))throw new Error('Unexpected historical manifests.');
 const manifests=historical.map(name=>{const bytes=readFileSync(directory+name);if(hash(bytes)!==delta.historicalManifests[name])throw new Error('Historical manifest changed: '+name);return JSON.parse(bytes);});
 const expected=Object.assign({},...manifests.map(m=>m.files));
 const roots=[...new Set([...manifests[0].roots,...manifests[2].roots,...historical.flatMap(name=>Object.keys(JSON.parse(readFileSync(directory+name)).files).filter(path=>path.startsWith('scripts/'))),'tests/migration/fixtures/known-browser-calls.json','scripts/migration-becqi-fingerprints.mjs'])];
 for(const [path,sha]of Object.entries(manifests.at(-2).historicalFixtures))if(hash(readFileSync(path))!==sha)throw new Error('Historical fixture changed: '+path);
 const paths=execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z','--',...roots],{encoding:'utf8'}).split('\0').filter(Boolean);
 const current=Object.fromEntries([...new Set(paths)].map(path=>[path,hash(readFileSync(path))]));
 const changed=compareBecqiSources(expected,delta,current);if(changed.length)throw new Error('Task 4F source comparison differs:\n'+changed.join('\n'));
 console.log(`Task 4F sources match ${Object.keys(current).length} paths; fifteen historical manifests preserved; ${allowed.length} reviewed Becqi paths.`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)checkBecqiSources();
