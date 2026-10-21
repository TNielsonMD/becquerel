import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const allowed = ["app/developer/database/[section]/page.tsx", "app/developer/layout.tsx", "backend/src/app.ts", "backend/src/privileged-cors.ts", "backend/src/routes/privileged.ts", "components/DeveloperClinicalWorkspace.tsx", "components/DatabaseEditForm.tsx", "components/DeveloperDatabase.tsx", "components/LearnPane.tsx", "components/SecondLookCorpusReview.tsx", "lib/developer-database/browser-session.tsx", "lib/developer-database/browser-state.ts", "lib/developer-database/browser-transport.ts", "lib/developer-database/clinical-data.ts", "lib/developer-database/corpus-operations.ts", "lib/developer-database/page-access.ts", "lib/developer-database/privileged-contracts.ts", "lib/developer-database/repository.ts", "lib/second-look/catalog.ts", "lib/supporting/browser-hooks.tsx", "scripts/migration-offline.mjs", "tests/migration/fixtures/known-browser-calls.json"];
const historical = ["source-fingerprints.json", "task3-auth-fingerprints.json", "task4a-backend-fingerprints.json", "task4a1-cancellation-fingerprints.json", "task4b-impression-fingerprints.json", "task4c-review-fingerprints.json", "task4c1-operation-fingerprints.json", "task4c2-transaction-fingerprints.json", "task4d-auth-performance-fingerprints.json", "task4e1a-learn-fingerprints.json", "task4e2-ssr-fingerprints.json", "task4e3-saved-resources-fingerprints.json", "task4e4-supporting-fingerprints.json"];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export function comparePrivilegedSources(expected, delta, current) {
  if (JSON.stringify(Object.keys(delta.files).sort()) !== JSON.stringify([...allowed].sort())) throw new Error('Privileged delta must contain exactly twenty-two reviewed paths.');
  const approved = { ...expected, ...delta.files };
  return [...new Set([...Object.keys(approved), ...Object.keys(current)])].filter(path => approved[path] !== current[path]).sort();
}
export function checkPrivilegedSources() {
  const directory = 'docs/azure-migration/';
  const delta = JSON.parse(readFileSync(directory + 'task4e5-privileged-fingerprints.json', 'utf8'));
  if (JSON.stringify(Object.keys(delta.historicalManifests).sort()) !== JSON.stringify([...historical].sort())) throw new Error('Unexpected historical manifests.');
  const manifests = historical.map(name => {
    const bytes = readFileSync(directory + name);
    if (sha(bytes) !== delta.historicalManifests[name]) throw new Error('Historical manifest changed: ' + name);
    return JSON.parse(bytes);
  });
  for (const [path, expected] of Object.entries(delta.historicalFixtures)) if (sha(readFileSync(path)) !== expected) throw new Error('Historical fixture changed: ' + path);
  const roots = [...new Set([...manifests[0].roots, ...manifests[2].roots, 'tests/migration/fixtures/known-browser-calls.json'])];
  const expected = Object.assign({}, ...manifests.map(value => value.files));
  const paths = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', ...roots], { encoding: 'utf8' }).split('\0').filter(Boolean);
  const current = Object.fromEntries([...new Set(paths)].map(path => [path, sha(readFileSync(path))]));
  const changed = comparePrivilegedSources(expected, delta, current);
  if (changed.length) throw new Error('Task 4E.5 source comparison differs:\n' + changed.join('\n'));
  console.log(`Task 4E.5 sources match ${Object.keys(current).length} paths; thirteen historical manifests preserved; twenty-two reviewed privileged paths.`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) checkPrivilegedSources();
