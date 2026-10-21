import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { collectInventory, scanSource, newCalls } from '../../scripts/migration-destinations';

test('browser AST guard reports known current calls separately and rejects new/changed fetch sites', () => {
  const known = JSON.parse(readFileSync('tests/migration/fixtures/known-browser-calls.json', 'utf8'));
  const current = collectInventory();
  assert.ok(current.length >= 26);
  assert.deepEqual(newCalls(current, known), [], 'Review additions explicitly; existing allowance is NOT a clean Vercel boundary.');
  assert.ok(current.some(call => call.expression === 'endpoint'), 'Dynamic save helper requires explicit cutover review.');
  const added = scanSource('components/NewClient.tsx', '"use client"; fetch(mode ? "/api/review" : "/api/impression", { method: "POST", body: JSON.stringify({report}) });');
  assert.deepEqual(added[0].urls, ['/api/impression', '/api/review']);
  assert.equal(newCalls([...current, ...added], known).length, 1);
  assert.equal(newCalls([...current, current[0]], known).length, 1, 'Duplicate call sites cannot hide behind a set.');
});

test('AST analysis excludes comments/strings and classifies permitted nonclinical and unknown dynamic calls', () => {
  assert.deepEqual(scanSource('components/Test.tsx', '// fetch("/api/review")\nconst text = \'fetch("/api/review")\';'), []);
  assert.equal(scanSource('components/Test.tsx', 'fetch("/api/preferences")')[0].classification, 'permitted-nonclinical');
  assert.equal(scanSource('components/Test.tsx', 'fetch(endpoint)')[0].classification, 'clinical-or-dynamic-review-required');
  assert.equal(scanSource('components/Test.tsx', 'window.fetch(`/api/${feature}`)')[0].classification, 'clinical-or-dynamic-review-required');
});

test('production/configuration fingerprints match historical baseline plus explicit Task 3 auth delta', () => {
  assert.match(execFileSync(process.execPath, ['scripts/migration-auth-fingerprints.mjs'], { encoding: 'utf8' }), /Task 3 sources match/);
});

test('offline guard fails closed even when a test catches fetch/TCP/HTTPS exceptions', () => {
  for (const expression of [
    'await fetch("https://offline.invalid").catch(()=>{})',
    'try { (await import("node:net")).connect(443,"offline.invalid"); } catch {}',
    'try { (await import("node:https")).get("https://offline.invalid"); } catch {}',
  ]) {
    const child = spawnSync(process.execPath, ['--import', resolve('tests/migration/helpers/offline-preload.mjs'), '--input-type=module', '-e', expression], { encoding: 'utf8', env: { NODE_ENV: 'test', PATH: process.env.PATH }, timeout: 3000 });
    assert.equal(child.status, 1); assert.match(child.stderr, /blocked 1 network attempt/); assert.doesNotMatch(child.stderr, /https:\/\/offline.invalid/);
  }
});


test('Task 3 source comparison rejects unrelated drift, altered auth, deleted and unexpected sources', async () => {
  const { compareTask3Sources } = createRequire(resolve('package.json'))('./scripts/migration-auth-fingerprints.mjs');
  const original = JSON.parse(readFileSync('docs/azure-migration/source-fingerprints.json', 'utf8'));
  const overlay = JSON.parse(readFileSync('docs/azure-migration/task3-auth-fingerprints.json', 'utf8'));
  const expected = { ...original.files, ...overlay.files };
  assert.deepEqual(compareTask3Sources(original, overlay, expected), []);
  for (const file of ['lib/auth/bearer-user.ts', 'lib/ai/prompts/reviewPrompt.ts', 'lib/unauthorized-new.ts']) {
    assert.deepEqual(compareTask3Sources(original, overlay, { ...expected, [file]: 'unreviewed' }), [file]);
  }
  const deleted = { ...expected }; delete deleted['lib/auth/authorized-user.ts'];
  assert.deepEqual(compareTask3Sources(original, overlay, deleted), ['lib/auth/authorized-user.ts']);
  assert.throws(() => compareTask3Sources(original, { files: { ...overlay.files, 'lib/ai/prompts/reviewPrompt.ts': 'hidden' } }, expected), /exactly the three/);
});
