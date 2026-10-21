import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const allowed = [
  "components/BecquerelApp.tsx",
  "lib/latency/trace.ts",
  "lib/second-look/phase1.ts",
  "supabase/migrations/20261021150000_review_operation_identity.sql"
];
const historical = ["source-fingerprints.json", "task3-auth-fingerprints.json", "task4a-backend-fingerprints.json", "task4a1-cancellation-fingerprints.json", "task4b-impression-fingerprints.json", "task4c-review-fingerprints.json"];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export function compareOperationSources(expected, delta, current) {
  if (JSON.stringify(Object.keys(delta.files).sort()) !== JSON.stringify([...allowed].sort())) throw new Error('Operation identity delta must contain exactly four reviewed paths.');
  const approved = { ...expected, ...delta.files };
  return [...new Set([...Object.keys(approved), ...Object.keys(current)])].filter(path => approved[path] !== current[path]).sort();
}
export function checkOperationSources() {
  const directory = 'docs/azure-migration/';
  const delta = JSON.parse(readFileSync(directory + 'task4c1-operation-fingerprints.json', 'utf8'));
  if (JSON.stringify(Object.keys(delta.historicalManifests).sort()) !== JSON.stringify([...historical].sort())) throw new Error('Unexpected historical manifests.');
  const manifests = historical.map(name => {
    const bytes = readFileSync(directory + name);
    if (sha(bytes) !== delta.historicalManifests[name]) throw new Error('Historical manifest changed: ' + name);
    return JSON.parse(bytes);
  });
  const roots = [...new Set([...manifests[0].roots, ...manifests[2].roots])];
  const expected = Object.assign({}, ...manifests.map(value => value.files));
  const paths = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', ...roots], { encoding: 'utf8' }).split('\0').filter(Boolean);
  const current = Object.fromEntries([...new Set(paths)].map(path => [path, sha(readFileSync(path))]));
  const changed = compareOperationSources(expected, delta, current);
  if (changed.length) throw new Error('Task 4C.1 source comparison differs:\n' + changed.join('\n'));
  console.log(`Task 4C.1 sources match ${Object.keys(current).length} paths; six historical manifests preserved; four explicit identity paths.`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) checkOperationSources();
