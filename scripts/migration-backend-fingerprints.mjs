import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { checkTask3Sources } from './migration-auth-fingerprints.mjs';

const roots = ['backend', '.gitignore', 'package.json', 'scripts/migration-offline.mjs', 'tests/migration/backend/loopback-preload.mjs'];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
export function compareBackendSources(manifest, current) {
  if (JSON.stringify(manifest.roots) !== JSON.stringify(roots)) throw new Error('Unexpected Task 4A source roots.');
  return [...new Set([...Object.keys(manifest.files), ...Object.keys(current)])].filter(path => manifest.files[path] !== current[path]).sort();
}
export function checkBackendSources() {
  checkTask3Sources();
  const manifest = JSON.parse(readFileSync('docs/azure-migration/task4a-backend-fingerprints.json', 'utf8'));
  if (hash(readFileSync('docs/azure-migration/task3-auth-fingerprints.json')) !== manifest.task3ManifestSha256) throw new Error('Historical Task 3 manifest changed.');
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', ...roots], { encoding: 'utf8' }).split('\0').filter(Boolean);
  const current = Object.fromEntries([...new Set(files)].map(path => [path, hash(readFileSync(path))]));
  const changed = compareBackendSources(manifest, current);
  if (changed.length) throw new Error('Task 4A source comparison differs:\n' + changed.join('\n'));
  console.log(`Task 4A sources match ${Object.keys(current).length} reviewed backend/configuration/isolation files.`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) checkBackendSources();
