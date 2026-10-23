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
  assert.equal(current.length, 10, 'Pricing and eight privileged relative fetches use the fixed-operation direct transport.');
  assert.equal(current.filter(call => call.file === 'lib/developer-database/browser-transport.ts').length, 1);
  assert.ok(!known.some((call: {urls: string[]}) => call.urls.includes('/api/developer/model-pricing')), 'Pricing is no longer an allowed relative Vercel request.');
  assert.equal(current.filter(call => call.file === 'lib/supporting/browser-transport.ts').length, 1);
  assert.deepEqual(newCalls(current, known), [], 'Review additions explicitly; existing allowance is NOT a clean Vercel boundary.');
  assert.ok(!current.some(call => call.expression === 'endpoint'), 'Untyped dynamic save endpoints must not return.');
  assert.equal(current.filter(call => call.file === 'lib/library/browser-transport.ts').length, 1);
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

test('production/configuration fingerprints match preserved historical baselines plus reviewed cancellation delta', () => {
  assert.match(execFileSync(process.execPath, ['scripts/migration-staging-permissions-fingerprints.mjs'], { encoding: 'utf8' }), /Task 2B.1 checkpoint/);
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

test('Task 4A source comparison retains backend protection with an explicit cancellation delta', () => {
  assert.match(execFileSync(process.execPath, ['scripts/migration-staging-permissions-fingerprints.mjs'], { encoding: 'utf8' }), /Task 2B.1 checkpoint/);
  const { compareBackendSources } = createRequire(resolve('package.json'))('./scripts/migration-backend-fingerprints.mjs');
  const manifest = JSON.parse(readFileSync('docs/azure-migration/task4a-backend-fingerprints.json', 'utf8'));
  assert.deepEqual(compareBackendSources(manifest, manifest.files), []);
  for (const path of ['backend/src/app.ts', 'backend/src/unreviewed.ts', 'package.json', 'tests/migration/backend/loopback-preload.mjs']) {
    assert.deepEqual(compareBackendSources(manifest, { ...manifest.files, [path]: 'unreviewed' }), [path]);
  }
  const deleted = { ...manifest.files }; delete deleted['backend/src/server.ts'];
  assert.deepEqual(compareBackendSources(manifest, deleted), ['backend/src/server.ts']);
  assert.throws(() => compareBackendSources({ ...manifest, roots: ['backend'] }, manifest.files), /Unexpected/);
});


test('Task 4A.1 comparison rejects auth/backend/clinical drift, extra allowed paths and missing sources', () => {
  const { compareMaintenanceSources } = createRequire(resolve('package.json'))('./scripts/migration-maintenance-fingerprints.mjs');
  const directory = 'docs/azure-migration/';
  const original = JSON.parse(readFileSync(directory + 'source-fingerprints.json', 'utf8'));
  const task3 = JSON.parse(readFileSync(directory + 'task3-auth-fingerprints.json', 'utf8'));
  const task4 = JSON.parse(readFileSync(directory + 'task4a-backend-fingerprints.json', 'utf8'));
  const delta = JSON.parse(readFileSync(directory + 'task4a1-cancellation-fingerprints.json', 'utf8'));
  const expected = { ...original.files, ...task3.files, ...task4.files };
  const current = { ...expected, ...delta.files };
  assert.deepEqual(compareMaintenanceSources(expected, delta, current), []);
  for (const path of ['lib/auth/bearer-user.ts', 'backend/src/app.ts', 'lib/ai/prompts/reviewPrompt.ts', 'lib/unauthorized.ts']) {
    assert.deepEqual(compareMaintenanceSources(expected, delta, { ...current, [path]: 'unreviewed' }), [path]);
  }
  const missing = { ...current }; delete missing['lib/auth/cancellation.ts'];
  assert.deepEqual(compareMaintenanceSources(expected, delta, missing), ['lib/auth/cancellation.ts']);
  assert.throws(() => compareMaintenanceSources(expected, { files: { ...delta.files, 'app/api/review/route.ts': 'hidden' } }, current), /exactly the eight/);
});

test('Task 4B comparison rejects unrelated clinical/auth drift and unreviewed source paths', () => {
  const { compareImpressionSources } = createRequire(resolve('package.json'))('./scripts/migration-impression-fingerprints.mjs');
  const directory = 'docs/azure-migration/';
  const manifests = ['source-fingerprints.json', 'task3-auth-fingerprints.json', 'task4a-backend-fingerprints.json', 'task4a1-cancellation-fingerprints.json'].map(name => JSON.parse(readFileSync(directory + name, 'utf8')));
  const expected = Object.assign({}, ...manifests.map(value => value.files));
  const delta = JSON.parse(readFileSync(directory + 'task4b-impression-fingerprints.json', 'utf8'));
  const current = { ...expected, ...delta.files };
  assert.deepEqual(compareImpressionSources(expected, delta, current), []);
  for (const path of ['lib/ai/impression.ts', 'lib/ai/prompts/impressionPrompt.ts', 'lib/auth/bearer-user.ts', 'backend/src/unauthorized.ts', 'app/api/impression/route.ts']) assert.deepEqual(compareImpressionSources(expected, delta, { ...current, [path]: 'unreviewed' }), [path]);
  const missing = { ...current }; delete missing['backend/src/routes/impression.ts'];
  assert.deepEqual(compareImpressionSources(expected, delta, missing), ['backend/src/routes/impression.ts']);
  assert.throws(() => compareImpressionSources(expected, { files: { ...delta.files, 'lib/ai/prompts/impressionPrompt.ts': 'hidden' } }, current), /exactly ten/);
});

test('Task 4C comparison rejects unauthorized Review/Second Look/Impression/auth changes and missing sources', () => {
  const { compareReviewSources } = createRequire(resolve('package.json'))('./scripts/migration-review-fingerprints.mjs');
  const directory = 'docs/azure-migration/';
  const expected = Object.assign({}, ...['source-fingerprints.json', 'task3-auth-fingerprints.json', 'task4a-backend-fingerprints.json', 'task4a1-cancellation-fingerprints.json', 'task4b-impression-fingerprints.json'].map(name => JSON.parse(readFileSync(directory + name, 'utf8')).files));
  const delta = JSON.parse(readFileSync(directory + 'task4c-review-fingerprints.json', 'utf8'));
  const current = { ...expected, ...delta.files };
  assert.deepEqual(compareReviewSources(expected, delta, current), []);
  for (const path of ['lib/ai/review.ts', 'lib/second-look/phase1.ts', 'lib/second-look/ranking.ts', 'lib/auth/bearer-user.ts', 'lib/ai/impression.ts', 'backend/src/unauthorized.ts']) assert.deepEqual(compareReviewSources(expected, delta, { ...current, [path]: 'unreviewed' }), [path]);
  const missing = { ...current }; delete missing['backend/src/routes/review.ts'];
  assert.deepEqual(compareReviewSources(expected, delta, missing), ['backend/src/routes/review.ts']);
  assert.throws(() => compareReviewSources(expected, { files: { ...delta.files, 'lib/ai/prompts/reviewPrompt.ts': 'hidden' } }, current), /exactly six/);
});

test('Task 4C.1 comparison rejects unauthorized clinical, schema, generator and auth drift', () => {
  const { compareOperationSources } = createRequire(resolve('package.json'))('./scripts/migration-operation-fingerprints.mjs');
  const d = 'docs/azure-migration/';
  const delta = JSON.parse(readFileSync(d + 'task4c1-operation-fingerprints.json', 'utf8'));
  const expected = Object.assign({}, ...Object.keys(delta.historicalManifests).map(name => JSON.parse(readFileSync(d + name, 'utf8')).files));
  const current = { ...expected, ...delta.files };
  assert.deepEqual(compareOperationSources(expected, delta, current), []);
  for (const path of [...Object.keys(delta.files), 'lib/ai/review.ts', 'lib/second-look/ranking.ts', 'lib/auth/bearer-user.ts', 'supabase/migrations/20261003120000_second_look_phase1.sql']) assert.deepEqual(compareOperationSources(expected, delta, { ...current, [path]: 'unexpected' }), [path]);
  const missing = { ...current }; delete missing['lib/latency/trace.ts'];
  assert.deepEqual(compareOperationSources(expected, delta, missing), ['lib/latency/trace.ts']);
  assert.throws(() => compareOperationSources(expected, { files: { ...delta.files, 'lib/ai/review.ts': 'hidden' } }, current), /exactly four/);
});

test('Task 4C.2 comparison rejects clinical, identity, historical SQL, transaction and auth drift', () => {
  const { compareTransactionSources } = createRequire(resolve('package.json'))('./scripts/migration-transaction-fingerprints.mjs');
  const d = 'docs/azure-migration/';
  const delta = JSON.parse(readFileSync(d + 'task4c2-transaction-fingerprints.json', 'utf8'));
  const expected = Object.assign({}, ...Object.keys(delta.historicalManifests).map(name => JSON.parse(readFileSync(d + name, 'utf8')).files));
  const current = { ...expected, ...delta.files };
  assert.deepEqual(compareTransactionSources(expected, delta, current), []);
  for (const path of [...Object.keys(delta.files), 'lib/ai/review.ts', 'lib/second-look/ranking.ts', 'lib/second-look/taxonomy.ts', 'lib/auth/bearer-user.ts', 'lib/latency/trace.ts', 'supabase/migrations/20261021150000_review_operation_identity.sql']) assert.deepEqual(compareTransactionSources(expected, delta, { ...current, [path]: 'unexpected' }), [path]);
  const missing = { ...current }; delete missing['lib/second-look/phase1.ts'];
  assert.deepEqual(compareTransactionSources(expected, delta, missing), ['lib/second-look/phase1.ts']);
  assert.throws(() => compareTransactionSources(expected, { files: { ...delta.files, 'lib/ai/review.ts': 'hidden' } }, current), /exactly two/);
});

test('manual PostgreSQL integration gate refuses unspecified or nonlocal environments before connecting', () => {
  for (const env of [
    { PATH: process.env.PATH },
    { PATH: process.env.PATH, PGHOST: 'production.invalid', PGDATABASE: 'becquerel_task4c2_test', BECQUEREL_DISPOSABLE_PG: 'yes' },
    { PATH: process.env.PATH, PGHOST: '127.0.0.1', PGDATABASE: 'application', BECQUEREL_DISPOSABLE_PG: 'yes' },
    { PATH: process.env.PATH, PGHOST: '127.0.0.1', PGDATABASE: 'becquerel_task4c2_test' },
  ]) {
    const result = spawnSync(process.execPath, ['tests/migration/postgres/transaction-concurrency.mjs', '--run-isolated-postgres'], { env: { ...env, NODE_ENV: 'test' }, encoding: 'utf8', timeout: 3000 });
    assert.equal(result.status, 1); assert.match(result.stderr, /Refusing connection/);
  }
});

test('Task 4D overlay rejects unreviewed auth/clinical/SQL drift and preserves all historical evidence', () => {
  const { compareAuthPerformanceSources } = createRequire(resolve('package.json'))('./scripts/migration-auth-performance-fingerprints.mjs');
  const directory='docs/azure-migration/';
  const delta=JSON.parse(readFileSync(directory+'task4d-auth-performance-fingerprints.json','utf8'));
  const expected=Object.assign({},...Object.keys(delta.historicalManifests).map(name=>JSON.parse(readFileSync(directory+name,'utf8')).files));
  const current={...expected,...delta.files};
  assert.deepEqual(compareAuthPerformanceSources(expected,delta,current),[]);
  for(const path of ['lib/auth/bearer-user.ts','lib/ai/prompts/reviewPrompt.ts','lib/second-look/phase1.ts','supabase/migrations/20261021160000_second_look_atomic_persistence.sql','lib/unknown.ts'])
    assert.deepEqual(compareAuthPerformanceSources(expected,delta,{...current,[path]:'unreviewed'}),[path]);
  const missing={...current};delete missing['lib/auth/authorization-policy.ts'];
  assert.deepEqual(compareAuthPerformanceSources(expected,delta,missing),['lib/auth/authorization-policy.ts']);
  assert.throws(()=>compareAuthPerformanceSources(expected,{files:{...delta.files,'lib/second-look/phase1.ts':'hidden'}},current),/exactly two/);
});


test('Task 4E.1A additive comparison rejects clinical/auth drift, missing sources and expanded exceptions', () => {
  const { compareLearnSources } = createRequire(resolve('package.json'))('./scripts/migration-learn-fingerprints.mjs');
  const directory = 'docs/azure-migration/';
  const delta = JSON.parse(readFileSync(directory + 'task4e1a-learn-fingerprints.json', 'utf8'));
  const expected = Object.assign({}, ...Object.keys(delta.historicalManifests).map(name => JSON.parse(readFileSync(directory + name, 'utf8')).files));
  const current = { ...expected, ...delta.files };
  assert.deepEqual(compareLearnSources(expected, delta, current), []);
  for (const file of ['lib/auth/bearer-user.ts', 'lib/ai/prompts/learnPrompt.ts', 'lib/second-look/phase1.ts', 'backend/src/routes/learn.ts', 'lib/unreviewed.ts']) assert.deepEqual(compareLearnSources(expected, delta, { ...current, [file]: 'drift' }), [file]);
  const missing = { ...current }; delete missing['lib/learn/service.ts'];
  assert.deepEqual(compareLearnSources(expected, delta, missing), ['lib/learn/service.ts']);
  assert.throws(() => compareLearnSources(expected, { files: { ...delta.files, 'lib/auth/bearer-user.ts': 'hidden' } }, current), /exactly eleven/);
});


test('Task 4E.2 delta rejects unrelated changes, missing sources and expanded exceptions', () => {
  const { compareLearnSsrSources } = createRequire(resolve('package.json'))('./scripts/migration-learn-ssr-fingerprints.mjs');
  const d = 'docs/azure-migration/', delta = JSON.parse(readFileSync(d + 'task4e2-ssr-fingerprints.json', 'utf8'));
  const expected = Object.assign({}, ...Object.keys(delta.historicalManifests).map(name => JSON.parse(readFileSync(d + name, 'utf8')).files));
  const current = { ...expected, ...delta.files }; assert.deepEqual(compareLearnSsrSources(expected, delta, current), []);
  for (const path of ['lib/ai/learn.ts','lib/auth/bearer-user.ts','lib/second-look/phase1.ts','backend/src/unreviewed.ts']) assert.deepEqual(compareLearnSsrSources(expected, delta, { ...current, [path]: 'unreviewed' }), [path]);
  const missing = { ...current }; delete missing['lib/learn/browser-transport.ts']; assert.deepEqual(compareLearnSsrSources(expected, delta, missing), ['lib/learn/browser-transport.ts']);
  assert.throws(() => compareLearnSsrSources(expected, { files: { ...delta.files, 'lib/ai/learn.ts': 'hidden' } }, current), /exactly ten/);
});


test('Task 4E.3 additive comparison rejects unrelated changes, missing files and widened exceptions', () => {
  const { compareSavedResourceSources } = createRequire(resolve('package.json'))('./scripts/migration-saved-resources-fingerprints.mjs');
  const d = 'docs/azure-migration/', delta = JSON.parse(readFileSync(d + 'task4e3-saved-resources-fingerprints.json', 'utf8'));
  const expected = Object.assign({}, ...Object.keys(delta.historicalManifests).map(name => JSON.parse(readFileSync(d + name, 'utf8')).files));
  const current = { ...expected, ...delta.files }; assert.deepEqual(compareSavedResourceSources(expected, delta, current), []);
  for (const path of ['lib/ai/learn.ts', 'lib/auth/bearer-user.ts', 'app/api/saved-topics/route.ts', 'backend/src/routes/review.ts', 'lib/unreviewed.ts']) assert.deepEqual(compareSavedResourceSources(expected, delta, { ...current, [path]: 'drift' }), [path]);
  const missing = { ...current }; delete missing['lib/library/saved-resources.ts']; assert.deepEqual(compareSavedResourceSources(expected, delta, missing), ['lib/library/saved-resources.ts']);
  assert.throws(() => compareSavedResourceSources(expected, { files: { ...delta.files, 'lib/ai/learn.ts': 'hidden' } }, current), /exactly eighteen/);
});


test('Task 4E.4 additive comparison rejects clinical/auth/SQL/saved-resource drift and expanded exceptions', () => {
  const { compareSupportingSources } = createRequire(resolve('package.json'))('./scripts/migration-supporting-fingerprints.mjs');
  const d='docs/azure-migration/', delta=JSON.parse(readFileSync(d+'task4e4-supporting-fingerprints.json','utf8'));
  const expected=Object.assign({},...Object.keys(delta.historicalManifests).map(name=>JSON.parse(readFileSync(d+name,'utf8')).files));
  const current={...expected,...delta.files}; assert.deepEqual(compareSupportingSources(expected,delta,current),[]);
  for(const path of ['lib/ai/review.ts','lib/auth/bearer-user.ts','lib/library/saved-resources.ts','backend/src/routes/learn.ts','app/api/feedback/route.ts','supabase/migrations/20261003120000_second_look_phase1.sql','lib/unreviewed.ts']) assert.deepEqual(compareSupportingSources(expected,delta,{...current,[path]:'drift'}),[path]);
  const missing={...current};delete missing['lib/supporting/browser-transport.ts'];assert.deepEqual(compareSupportingSources(expected,delta,missing),['lib/supporting/browser-transport.ts']);
  assert.throws(()=>compareSupportingSources(expected,{files:{...delta.files,'lib/auth/bearer-user.ts':'hidden'}},current),/exactly sixteen/);
});


test('Task 4E.5 rejects unrelated auth/clinical/SQL/legacy changes, missing files and widened exceptions',()=>{
  const {comparePrivilegedSources}=createRequire(resolve('package.json'))('./scripts/migration-privileged-fingerprints.mjs');
  const d='docs/azure-migration/',delta=JSON.parse(readFileSync(d+'task4e5-privileged-fingerprints.json','utf8'));
  const expected=Object.assign({},...Object.keys(delta.historicalManifests).map(name=>JSON.parse(readFileSync(d+name,'utf8')).files)),current={...expected,...delta.files};
  assert.deepEqual(comparePrivilegedSources(expected,delta,current),[]);
  for(const file of ['lib/auth/bearer-user.ts','lib/second-look/phase1.ts','app/api/developer/second-look/route.ts','lib/ai/prompts/learnPrompt.ts','supabase/migrations/20261003140000_second_look_hard_purge.sql','lib/unreviewed.ts'])assert.deepEqual(comparePrivilegedSources(expected,delta,{...current,[file]:'drift'}),[file]);
  const missing={...current};delete missing['lib/developer-database/browser-transport.ts'];assert.deepEqual(comparePrivilegedSources(expected,delta,missing),['lib/developer-database/browser-transport.ts']);
  assert.throws(()=>comparePrivilegedSources(expected,{files:{...delta.files,'lib/auth/bearer-user.ts':'hidden'}},current),/exactly twenty-two/);
});

 test('Task 4E.6 comparison rejects unrelated source drift, deletions and additions',async()=>{const {compareAnalyticsSources}=createRequire(resolve('package.json'))('./scripts/migration-analytics-fingerprints.mjs');const delta=JSON.parse(readFileSync('docs/azure-migration/task4e6-analytics-fingerprints.json','utf8'));const approved={...delta.files,'lib/ai/prompts/reviewPrompt.ts':'frozen'};assert.deepEqual(compareAnalyticsSources(approved,delta,approved),[]);for(const path of ['lib/ai/prompts/reviewPrompt.ts','lib/auth/bearer-user.ts','components/DeveloperAnalyticsWorkspace.tsx'])assert.deepEqual(compareAnalyticsSources(approved,delta,{...approved,[path]:'tampered'}),[path]);const deleted={...approved};delete deleted['components/DeveloperAnalyticsWorkspace.tsx'];assert.deepEqual(compareAnalyticsSources(approved,delta,deleted),['components/DeveloperAnalyticsWorkspace.tsx']);});

 test('Task 4F comparison rejects clinical/auth/SQL drift and widened exceptions',()=>{const {compareBecqiSources}=createRequire(resolve('package.json'))('./scripts/migration-becqi-fingerprints.mjs');const delta=JSON.parse(readFileSync('docs/azure-migration/task4f-becqi-fingerprints.json','utf8'));const current={...delta.files,'lib/becqi/config.ts':'frozen'};assert.deepEqual(compareBecqiSources(current,delta,current),[]);for(const path of ['lib/becqi/config.ts','lib/becqi/execution.ts','lib/auth/bearer-user.ts','lib/unreviewed.ts'])assert.deepEqual(compareBecqiSources(current,delta,{...current,[path]:'drift'}),[path]);const missing={...current};delete missing['lib/becqi/execution.ts'];assert.deepEqual(compareBecqiSources(current,delta,missing),['lib/becqi/execution.ts']);assert.throws(()=>compareBecqiSources(current,{files:{...delta.files,'lib/becqi/config.ts':'hidden'}},current),/Unexpected/);});

 test('Task 4G.1 rejects clinical/auth/SQL/Becqi drift, deletions and widened exceptions',()=>{const {comparePrimarySources}=createRequire(resolve('package.json'))('./scripts/migration-primary-fingerprints.mjs');const delta=JSON.parse(readFileSync('docs/azure-migration/task4g1-primary-fingerprints.json','utf8'));const current={...delta.files,'lib/becqi/config.ts':'frozen'};assert.deepEqual(comparePrimarySources(current,delta,current),[]);for(const path of ['lib/becqi/config.ts','lib/clinical/browser-transport.ts','lib/auth/bearer-user.ts','lib/ai/prompts/reviewPrompt.ts','supabase/migrations/20261021160000_second_look_atomic_persistence.sql','lib/unreviewed.ts'])assert.deepEqual(comparePrimarySources(current,delta,{...current,[path]:'drift'}),[path]);const missing={...current};delete missing['components/BecquerelApp.tsx'];assert.deepEqual(comparePrimarySources(current,delta,missing),['components/BecquerelApp.tsx']);assert.throws(()=>comparePrimarySources(current,{files:{...delta.files,'lib/auth/bearer-user.ts':'hidden'}},current),/Unexpected/);});

test('Task 4G.2 rejects clinical/auth/SQL drift, missing files and widened pricing exceptions',()=>{
 const {comparePricingSources}=createRequire(resolve('package.json'))('./scripts/migration-pricing-fingerprints.mjs');
 const delta=JSON.parse(readFileSync('docs/azure-migration/task4g2-pricing-fingerprints.json','utf8'));
 const current={...delta.files,'lib/member-analytics/cost.ts':'frozen'};
 assert.deepEqual(comparePricingSources(current,delta,current),[]);
 for(const path of ['lib/member-analytics/cost.ts','lib/auth/bearer-user.ts','lib/ai/prompts/reviewPrompt.ts','supabase/migrations/20261004120000_member_analytics.sql','lib/unreviewed.ts'])assert.deepEqual(comparePricingSources(current,delta,{...current,[path]:'drift'}),[path]);
 const missing={...current};delete missing['lib/member-analytics/model-pricing-service.ts'];assert.deepEqual(comparePricingSources(current,delta,missing),['lib/member-analytics/model-pricing-service.ts']);
 assert.throws(()=>comparePricingSources(current,{files:{...delta.files,'lib/member-analytics/cost.ts':'hidden'}},current),/Unexpected/);
});
