import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const sha256 = value => createHash('sha256').update(value).digest('hex');
const allowed = ['lib/auth/authorized-user.ts', 'lib/auth/authorization-policy.ts', 'lib/auth/bearer-user.ts'];

export function compareTask3Sources(original, overlay, current) {
  if (JSON.stringify(Object.keys(overlay.files).sort()) !== JSON.stringify([...allowed].sort())) {
    throw new Error('Task 3 overlay must contain exactly the three reviewed authentication files.');
  }
  const expected = { ...original.files, ...overlay.files };
  return [...new Set([...Object.keys(expected), ...Object.keys(current)])].filter(file => expected[file] !== current[file]).sort();
}

export function checkTask3Sources() {
  const originalBytes = readFileSync('docs/azure-migration/source-fingerprints.json');
  const overlay = JSON.parse(readFileSync('docs/azure-migration/task3-auth-fingerprints.json', 'utf8'));
  if (sha256(originalBytes) !== overlay.originalManifestSha256) throw new Error('Historical source manifest changed.');
  const original = JSON.parse(originalBytes);
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', ...original.roots], { encoding: 'utf8' }).split('\0').filter(Boolean);
  const current = Object.fromEntries([...new Set(files)].map(file => [file, sha256(readFileSync(file))]));
  const changed = compareTask3Sources(original, overlay, current);
  if (changed.length) throw new Error('Task 3 source comparison differs:\n' + changed.join('\n'));
  console.log('Task 3 sources match: 217 original files unchanged; 1 reviewed auth extraction; 2 new auth files.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) checkTask3Sources();
