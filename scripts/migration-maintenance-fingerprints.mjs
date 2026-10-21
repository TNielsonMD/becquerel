import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const allowed = [
  'lib/auth/bearer-user.ts', 'lib/auth/authorization-policy.ts', 'lib/auth/cancellation.ts',
  'lib/supabase/admin.ts', 'lib/second-look/catalog.ts', 'lib/radiopaedia/topicMapping.ts',
  'backend/src/app.ts', 'backend/src/lifecycle.ts',
];
const historical = ['source-fingerprints.json', 'task3-auth-fingerprints.json', 'task4a-backend-fingerprints.json'];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export function compareMaintenanceSources(expected, delta, current) {
  if (JSON.stringify(Object.keys(delta.files).sort()) !== JSON.stringify([...allowed].sort())) throw new Error('Maintenance delta must contain exactly the eight cancellation paths.');
  const approved = { ...expected, ...delta.files };
  return [...new Set([...Object.keys(approved), ...Object.keys(current)])].filter(path => approved[path] !== current[path]).sort();
}
export function checkMaintenanceSources() {
  const directory = 'docs/azure-migration/';
  const delta = JSON.parse(readFileSync(directory + 'task4a1-cancellation-fingerprints.json', 'utf8'));
  if (JSON.stringify(Object.keys(delta.historicalManifests).sort()) !== JSON.stringify([...historical].sort())) throw new Error('Unexpected historical manifests.');
  const manifests = historical.map(name => {
    const bytes = readFileSync(directory + name);
    if (sha(bytes) !== delta.historicalManifests[name]) throw new Error('Historical manifest changed: ' + name);
    return JSON.parse(bytes);
  });
  const [original, task3, task4] = manifests;
  const roots = [...new Set([...original.roots, ...task4.roots])];
  const expected = { ...original.files, ...task3.files, ...task4.files };
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', ...roots], { encoding: 'utf8' }).split('\0').filter(Boolean);
  const current = Object.fromEntries([...new Set(files)].map(path => [path, sha(readFileSync(path))]));
  const changed = compareMaintenanceSources(expected, delta, current);
  if (changed.length) throw new Error('Maintenance source comparison differs:\n' + changed.join('\n'));
  console.log(`Task 4A.1 sources match ${Object.keys(current).length} clinical/auth/backend/configuration paths; historical manifests preserved; eight explicit cancellation paths.`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) checkMaintenanceSources();
