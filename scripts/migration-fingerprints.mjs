import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const target = 'docs/azure-migration/source-fingerprints.json';
const roots = ['app', 'components', 'lib', 'supabase', 'proxy.ts', 'next.config.ts', 'tsconfig.json', 'next-env.d.ts', 'package-lock.json', 'AGENTS.md'];
const files = [...new Set(execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', ...roots], { encoding: 'utf8' }).split('\0').filter(Boolean))].sort();
const hashes = Object.fromEntries(files.map(file => [file, createHash('sha256').update(readFileSync(file)).digest('hex')]));
const manifest = { algorithm: 'sha256', roots, files: hashes };
if (process.argv[2] === '--write') {
  writeFileSync(target, JSON.stringify(manifest, null, 2) + '\n');
  console.log(`Recorded ${files.length} production/configuration files. Review baseline updates explicitly.`);
} else {
  const expected = JSON.parse(readFileSync(target, 'utf8'));
  const changed = [...new Set([...Object.keys(expected.files), ...files])].filter(file => expected.files[file] !== hashes[file]);
  if (changed.length) { console.error('Baseline differs:\n' + changed.join('\n')); process.exitCode = 1; }
  else console.log(`Baseline matches ${files.length} production/configuration files.`);
}
