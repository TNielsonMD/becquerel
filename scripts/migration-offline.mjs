import { spawnSync } from 'node:child_process';
import { readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';

// Allowlisted commands only: never run an arbitrary package script or load .env files.
const legacy = [
  ['architecture', ['scripts/test-review-architecture.ts'], false],
  ['auth', ['scripts/test-auth.ts'], false],
  ['learn-workspace', ['scripts/test-learn-workspace.ts'], false],
  ['radiopaedia', ['scripts/test-radiopaedia.ts'], false],
  ...['impression', 'second-look', 'learn-cache', 'becqi', 'member-analytics', 'developer-console', 'developer-database', 'radiographics', 'ui'].map(name => [
    name,
    ['--test', ...readdirSync(`tests/${name}`).filter(f => /\.test\.tsx?$/.test(f)).sort().map(f => `tests/${name}/${f}`)],
    !['impression', 'second-look', 'radiographics', 'ui'].includes(name),
  ]),
];
const migration = [['migration', ['--test', ...readdirSync('tests/migration').filter(f => /\.test\.ts$/.test(f) && !['cancellation-accounting-backend.test.ts', 'body-transport-backend.test.ts', 'backend.test.ts', 'impression-backend.test.ts', 'review-backend.test.ts', 'learn-backend.test.ts', 'learn-boundary-backend.test.ts', 'saved-resources-backend.test.ts', 'supporting-backend.test.ts', 'privileged-backend.test.ts', 'developer-analytics-backend.test.ts', 'becqi-backend.test.ts', 'primary-backend.test.ts', 'primary-stream-backend.test.ts', 'pricing-backend.test.ts'].includes(f)).sort().map(f => `tests/migration/${f}`)], true]];
const backend = [['backend', ['--test', '--test-concurrency=1', 'tests/migration/cancellation-accounting-backend.test.ts', 'tests/migration/body-transport-backend.test.ts', 'tests/migration/backend.test.ts', 'tests/migration/impression-backend.test.ts', 'tests/migration/review-backend.test.ts', 'tests/migration/learn-backend.test.ts', 'tests/migration/learn-boundary-backend.test.ts', 'tests/migration/saved-resources-backend.test.ts', 'tests/migration/supporting-backend.test.ts', 'tests/migration/privileged-backend.test.ts', 'tests/migration/developer-analytics-backend.test.ts', 'tests/migration/becqi-backend.test.ts', 'tests/migration/primary-backend.test.ts', 'tests/migration/primary-stream-backend.test.ts', 'tests/migration/pricing-backend.test.ts'], true]];
const mode = process.argv[2] ?? 'all';
if (!['existing', 'migration', 'all', 'backend'].includes(mode)) throw new Error('Use existing, migration, backend, or all.');
const selected = mode === 'existing' ? legacy : mode === 'migration' ? [...migration, ...backend] : mode === 'backend' ? backend : [...legacy, ...migration, ...backend];
const env = { NODE_ENV: 'test', MOCK_AI: 'true', TZ: 'UTC' };
for (const key of ['PATH', 'HOME', 'TMPDIR', 'TEMP', 'TMP', 'SystemRoot', 'LANG', 'BECQUEREL_BROWSER_TEST_MODULE', 'BECQUEREL_TEST_CHROME']) if (process.env[key]) env[key] = process.env[key];
const results = [];
for (const [name, args, server] of selected) {
  const preload = name === 'backend' ? 'tests/migration/backend/loopback-preload.mjs' : 'tests/migration/helpers/offline-preload.mjs';
  const command = [...(server ? ['--conditions=react-server'] : []), '--import', resolve(preload), '--import', 'tsx', ...args];
  const started = performance.now();
  const child = spawnSync(process.execPath, command, { env, encoding: 'utf8', timeout: 120_000, maxBuffer: 8 * 1024 * 1024 });
  const output = `${child.stdout ?? ''}${child.stderr ?? ''}`;
  const count = kind => { const match = output.match(new RegExp(`(?:# |ℹ )${kind} (\\d+)`)); return match ? Number(match[1]) : null; };
  const result = { suite: name, command: `node ${command.map(v => v === resolve(preload) ? preload : v).join(' ')}`, result: child.status === 0 && !child.error ? 'pass' : 'fail', tests: count('tests'), passed: count('pass'), failed: count('fail'), skipped: count('skipped'), todo: count('todo'), durationMs: Math.round(performance.now() - started), diagnostic: child.error?.message ?? null, failureDetails: child.status === 0 ? [] : output.split('\n').filter(line => /✖|not ok|error:|AssertionError|Migration offline guard/.test(line)).slice(0, 14) };
  results.push(result);
  process.stdout.write(`${name}: ${result.result}; tests=${result.tests}, pass=${result.passed}, fail=${result.failed}, skip=${result.skipped}, todo=${result.todo}; ${result.durationMs}ms\n`);
  if (process.argv.includes('--verbose')) process.stdout.write(output);
  else if (result.result === 'fail') process.stdout.write(output.split('\n').filter(line => /✖|not ok|error:|AssertionError|Migration offline guard/.test(line)).slice(0, 14).join('\n') + '\n');
}
// Explicit scratch output option. No repository artifacts are overwritten by default.
const outputIndex = process.argv.indexOf('--results');
if (outputIndex !== -1) {
  const destination = process.argv[outputIndex + 1];
  if (!destination || !resolve(destination).startsWith('/tmp/')) throw new Error('Results must be written beneath /tmp/.');
  writeFileSync(destination, JSON.stringify({ node: process.version, mode, results }, null, 2) + '\n');
}
if (results.some(r => r.result === 'fail')) process.exitCode = 1;
