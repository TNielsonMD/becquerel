import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterResponseScheduler } from '../../backend/src/clinical/accounting';
import type { User } from '@supabase/supabase-js';
import { AuthApiError } from '@supabase/supabase-js';
import { performance } from 'node:perf_hooks';
import { createBackend, type BackendOptions } from '../../backend/src/lifecycle';
import { IMPRESSION_BODY_LIMIT } from '../../backend/src/clinical/body';
import { ensureAuthorizedProfile } from '../../lib/auth/authorization-policy';
import { canManageSecondLookCatalog } from '../../lib/second-look/catalog';
import { canManageRadiopaedia } from '../../lib/radiopaedia/topicMapping';
import { RouteHarness, deferred, REPORT, REVIEW, USER_A, USER_B, requireLocal } from './helpers/route-harness';
import { RECONCILIATION_FIXTURES } from '../impression/fixtures';
import { request, openHttp } from './backend/raw-http';

const options = { timeout: 15000 };
async function within<T>(promise: Promise<T>, ms = 5000): Promise<T> {
  let timer!: ReturnType<typeof setTimeout>;
  try { return await Promise.race([promise, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Explicit synchronization deadline exceeded.')), ms); })]); }
  finally { clearTimeout(timer); }
}
function cancelled(signal: AbortSignal, entered: ReturnType<typeof deferred<void>>) {
  return new Promise<never>((_, reject) => {
    const abort = () => { signal.removeEventListener('abort', abort); reject(new DOMException('Synthetic cancellation.', 'AbortError')); };
    signal.addEventListener('abort', abort, { once: true }); entered.resolve(); if (signal.aborted) abort();
  });
}
async function fixture(run: (f: {
  h: RouteHarness; backend: ReturnType<typeof createBackend>; port: number;
  deps: NonNullable<BackendOptions['authDependencies']>; events: unknown[];
  model: (params: any, signal?: AbortSignal) => Promise<any>;
}) => Promise<void>, config: BackendOptions = {}) {
  const h = new RouteHarness().install();
  // Reload the legacy route so its imported after() belongs to this fixture.
  delete requireLocal.cache[requireLocal.resolve('./app/api/review/route.ts')];
  delete requireLocal.cache[requireLocal.resolve('./lib/auth/authorized-user.ts')];
  seedSecondLook(h);
  const deps: NonNullable<BackendOptions['authDependencies']> = {
    verifyToken: async token => ({ data: { user: { id: token === 'b' ? USER_B : USER_A, email: token === 'b' ? 'member1@example.invalid' : 'member0@example.invalid' } as User }, error: null }),
    authorizeUser: ensureAuthorizedProfile, developerPermission: canManageSecondLookCatalog, mappingPermission: canManageRadiopaedia,
  };
  const events: unknown[] = [];
  const backend = createBackend({ ...config, authDependencies: deps, diagnostic: event => events.push(event) });
  let revoke = () => {};
  const f = { h, backend, deps, events, port: 0, model: async (params: any, _signal?: AbortSignal) => h.provider(params) };
  const client = requireLocal('./lib/ai/client.ts').getOpenAIClient();
  client.responses.parse = async (params: any, requestOptions?: { signal?: AbortSignal }) => {
    h.providerCalls.push(params);
    if (requestOptions) assert.deepEqual(Object.keys(requestOptions), ['signal']);
    return f.model(params, requestOptions?.signal);
  };
  try {
    const address = await backend.listen(); f.port = address.port;
    revoke = (await import('./backend/loopback-preload.mjs' as string)).allowBackendPort(f.port);
    await run(f);
    await within(backend.application.drain());
  } finally {
    await backend.shutdown(); revoke();
    await h.close(); assert.equal(backend.application.pendingWork(), 0, 'Fixture must settle every test-owned task.');
  }
}
function post(port: number, body: unknown, token = 'a', extra: string[] = []) {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return request(port, '/api/review', [...(token ? ['Authorization: Bearer ' + token] : []), 'Content-Type: application/json', 'Content-Length: ' + Buffer.byteLength(text), ...extra], 'POST', text);
}
function ledger(h: RouteHarness) { return h.tables.member_api_requests.at(-1)!; }
function normalize(row: Record<string, any>) {
  const { id, request_id, started_at, finished_at, duration_ms, provider_response_id, ...rest } = row; return rest;
}
function seedSecondLook(h: RouteHarness) {
  for (const table of ['second_look_concepts', 'second_look_concept_aliases', 'second_look_taxonomy_values', 'second_look_taxonomy_aliases', 'second_look_concept_applicability', 'second_look_user_utility_state', 'second_look_global_utility', 'review_events']) h.tables[table] = [];
  h.tables.second_look_taxonomy_values = ['modality', 'body_region'].map(dimension => ({ id: crypto.randomUUID(), dimension, key: 'other', display_name: 'Other', status: 'active', modality_id: null }));
}
const input = (report = REPORT, secondLook = true, majorEditsOnly = true) => ({ report, options: { secondLook, majorEditsOnly } });
const suggestion = (key = 'venous_extension', priority = 'high') => ({ feedbackKey: 'renal_mass__' + key, findingKey: 'renal_mass', associationKey: key, title: 'Synthetic check ' + key, reason: 'Synthetic review consideration.', priority, confidence: 'needs_image_confirmation' });
function canonical(h: RouteHarness, value: any): any {
  const ids = new Map<string, string>();
  for (const row of h.tables.second_look_concepts) ids.set(row.id, 'concept:' + row.concept_key);
  for (const row of h.tables.second_look_taxonomy_values) ids.set(row.id, 'taxonomy:' + row.dimension + ':' + row.key);
  for (const row of h.tables.review_events) ids.set(row.id, 'review:' + row.user_id + ':' + row.request_id);
  for (const row of h.tables.second_look_exposures) ids.set(row.id, 'exposure:' + ids.get(row.review_event_id) + ':' + ids.get(row.second_look_concept_id) + ':' + row.context_scope);
  for (const row of h.tables.member_api_requests) ids.set(row.id, 'api:' + row.user_id + ':' + row.feature);
  const walk = (item: any): any => {
    if (Array.isArray(item)) return item.map(walk);
    if (item && typeof item === 'object') return Object.fromEntries(Object.entries(item).filter(([key]) => !['p_seen_at', 'started_at', 'finished_at', 'duration_ms', 'updated_at', 'shown_at', 'last_seen_at', 'first_seen_at', 'created_at', 'provider_response_id'].includes(key)).map(([key, child]) => [key, key === 'id' && typeof child === 'string' && !ids.has(child) && !child.startsWith('sl-') && !child.startsWith('edit-') ? '<generated-row-id>' : key === 'feedbackId' && !ids.has(String(child)) ? '<transient-feedback-id>' : walk(child)]));
    return typeof item === 'string' ? ids.get(item) ?? item : item;
  };
  return walk(value);
}
function snapshot(h: RouteHarness) {
  return canonical(h, Object.fromEntries(['second_look_concepts', 'second_look_concept_aliases', 'second_look_taxonomy_values', 'second_look_taxonomy_aliases', 'second_look_concept_applicability', 'review_events', 'second_look_exposures', 'second_look_user_utility_state', 'member_api_requests', 'member_model_usage'].map(key => [key, h.tables[key]])));
}
function assertOwnership(h: RouteHarness, output: any, user = USER_A) {
  for (const item of output.secondLook) {
    const exposure = h.tables.second_look_exposures.find(row => row.id === item.feedbackId);
    assert.ok(exposure, 'Processed feedback ID must reference the persisted exposure.');
    assert.equal(exposure.user_id, user);
    const event = h.tables.review_events.find(row => row.id === exposure.review_event_id)!; assert.equal(event.user_id, user);
    assert.equal(h.tables.second_look_concepts.find(row => row.id === exposure.second_look_concept_id)!.concept_key, item.associationKey === 'alias_check' ? 'canonical_check' : item.associationKey);
  }
}
const cases = [
  { id: 'normal', report: 'SYNTHETIC chest radiograph. No acute abnormality.', count: 0 },
  { id: 'abdomen-abnormal', report: REPORT, count: 1 },
  { id: 'trauma', report: 'SYNTHETIC CT trauma chest abdomen pelvis. Right rib fractures and abdominal wall contusion.', count: 4 },
  { id: 'laterality', report: RECONCILIATION_FIXTURES[2].report, count: 1 },
  { id: 'contradiction', report: RECONCILIATION_FIXTURES[0].report, count: 1 },
  { id: 'omission', report: 'SYNTHETIC CT abdomen. FINDINGS: Renal mass. IMPRESSION: No acute abnormality.', count: 1 },
  { id: 'vascular', report: 'SYNTHETIC CTA abdomen. FINDINGS: Renal mass abuts the renal vein and IVC.', count: 2 },
  { id: 'several-candidates', report: REPORT, count: 4 },
  { id: 'applicability', report: REPORT, count: 2 },
  { id: 'existing-concept', report: REPORT, count: 1 },
  { id: 'new-concept', report: REPORT, count: 1 },
  { id: 'alias', report: REPORT, count: 1 },
  { id: 'merged-concept', report: REPORT, count: 1 },
  { id: 'ranking', report: REPORT, count: 2 },
  { id: 'long', report: 'x'.repeat(100000), count: 1 },
  { id: 'second-look-disabled', report: REPORT, count: 2, secondLook: false },
  { id: 'learn-fallback', report: REPORT, count: 1 },
];
for (const item of cases) test('Legacy/HTTP Review clinical, model and database parity: ' + item.id, options, () => fixture(async f => {
  const candidates = Array.from({ length: item.count }, (_, i) => suggestion(['alias', 'merged-concept'].includes(item.id) ? 'alias_check' : 'synthetic_check_' + i, i ? 'medium' : 'high'));
  if (['existing-concept', 'applicability', 'alias', 'merged-concept', 'ranking'].includes(item.id)) {
    f.h.tables.second_look_concepts.push({ id: crypto.randomUUID(), concept_key: ['alias', 'merged-concept'].includes(item.id) ? 'canonical_check' : 'synthetic_check_0', lifecycle_status: 'validated', merged_into_id: null });
    if (item.id === 'merged-concept') f.h.tables.second_look_concepts.push({ id: crypto.randomUUID(), concept_key: 'alias_check', lifecycle_status: 'deprecated', merged_into_id: f.h.tables.second_look_concepts[0].id });
    if (item.id === 'ranking') {
      const scope = requireLocal('./lib/second-look/context.ts').deriveSecondLookContext(REPORT, requireLocal('./lib/radiology/knowledge.ts').retrieveRelevantKnowledge(REPORT).studyTags, 'renal_mass').contextScope;
      f.h.tables.second_look_user_utility_state.push({ user_id: USER_A, second_look_concept_id: f.h.tables.second_look_concepts[0].id, context_scope: scope, utility_state: 'not_useful' });
    }
    if (item.id === 'alias') f.h.tables.second_look_concept_aliases.push({ alias_key: 'alias_check', concept_id: f.h.tables.second_look_concepts[0].id });
    if (item.id === 'applicability') f.h.tables.second_look_concept_applicability.push({ second_look_concept_id: f.h.tables.second_look_concepts[0].id, rule_type: 'exclude', taxonomy: { dimension: 'modality', key: 'other' } });
  }
  const baseline = structuredClone(f.h.tables);
  f.model = async params => ({ ...(await f.h.provider(params)), output_parsed: { ...REVIEW, secondLook: candidates, ...(item.id === 'normal' ? { edits: [], impression: ['No acute abnormality.'], learnTopics: [] } : {}), ...(item.id === 'learn-fallback' ? { learnTopics: [] } : {}) } });
  const payload = { ...input(item.report, item.secondLook ?? true), userId: USER_B, arbitrary: 'stripped' };
  const trace = 'synthetic-review-' + item.id;
  const old = await f.h.call('review', payload, 'POST', { 'X-Becquerel-Trace-ID': trace }); await f.h.flush();
  const oldJson = await old.json(), oldGraph = snapshot(f.h), oldOutput = canonical(f.h, oldJson), oldCalls = clinicalCalls(f.h), oldCall = f.h.providerCalls.at(-1);
  if (oldJson.secondLook.length && f.h.tables.second_look_exposures.length) assertOwnership(f.h, oldJson);
  f.h.tables = structuredClone(baseline); f.h.calls = []; f.h.providerCalls = [];
  const next = await post(f.port, payload, 'a', ['X-Becquerel-Trace-ID: ' + trace]); await f.backend.application.drain();
  assert.equal(next.status, old.status); assert.deepEqual(canonical(f.h, next.body), oldOutput);
  assert.equal(next.headers['cache-control'], old.headers.get('cache-control')); assert.equal(next.headers['x-becquerel-trace-id'], trace);
  assert.deepEqual(f.h.providerCalls[0], oldCall); assert.equal(f.h.providerCalls.length, 1); assert.equal(oldCall.text.format.name, 'radiology_review');
  assert.deepEqual(snapshot(f.h), oldGraph); assert.deepEqual(clinicalCalls(f.h), oldCalls); assert.equal(ledger(f.h).user_id, USER_A); assert.equal(ledger(f.h).feature, 'review');
  assert.equal(f.h.tables.member_model_usage.length, 1); assert.equal(f.h.tables.member_model_usage[0].estimated_cost_usd, 0.00039);
  assertOwnership(f.h, next.body);
  assert.doesNotMatch(JSON.stringify([f.h.tables.member_api_requests, f.h.tables.member_model_usage, f.events]), /SYNTHETIC|REPORT:|Bearer|service-role/);
}));

for (const [table, method] of [
  ['second_look_concept_aliases', 'GET'], ['second_look_concepts', 'POST'],
  ['second_look_taxonomy_values', 'GET'], ['second_look_taxonomy_values', 'POST'],
  ['second_look_concept_applicability', 'GET'], ['rpc/persist_second_look_review', 'POST'],
  ['second_look_exposures', 'POST'], ['second_look_exposures', 'GET'],
  ['second_look_user_utility_state', 'GET'], ['second_look_user_utility_state', 'POST'], ['second_look_user_utility_state', 'PATCH'],
]) test('Second Look fail-open and partial-write parity: ' + table + '/' + method, options, () => fixture(async f => {
  f.model = async params => ({ ...(await f.h.provider(params)), output_parsed: { ...REVIEW, secondLook: [suggestion()] } });
  const before = structuredClone(f.h.tables), saved = console.error, messages: unknown[][] = [];
  const internalStage = table === 'second_look_exposures' ? (method === 'POST' ? 'exposures' : 'result') : table === 'second_look_user_utility_state' && method !== 'GET' ? (method === 'POST' ? 'utility_insert' : 'utility_update') : undefined;
  f.h.persistenceStage = async stage => { if (stage === internalStage) throw new Error('Synthetic transaction-stage failure'); };
  console.error = (...args) => { messages.push(args); };
  globalThis.fetch = async (url, init) => {
    const req = new Request(url, init);
    if (new URL(req.url).pathname === '/rest/v1/' + table && req.method === method) return Response.json({ message: 'SYNTHETIC_PRIVATE_SQL_DETAIL' }, { status: 400 });
    return f.h.fetch(req);
  };
  try {
    const trace = 'synthetic-failure-' + table.replaceAll('/', '-') + '-' + method;
    const old = await f.h.call('review', input(), 'POST', { 'X-Becquerel-Trace-ID': trace }); await f.h.flush();
    const oldBody = canonical(f.h, await old.json()), oldGraph = snapshot(f.h);
    assert.equal(messages.length, 1); messages.length = 0;
    f.h.tables = structuredClone(before);
    const next = await post(f.port, input(), 'a', ['X-Becquerel-Trace-ID: ' + trace]); await f.backend.application.drain();
    assert.equal(next.status, old.status); assert.equal(next.status, 200);
    assert.deepEqual(canonical(f.h, next.body), oldBody); assert.deepEqual(snapshot(f.h), oldGraph);
    assert.equal(messages.length, 0, 'Standalone fail-open must never use the legacy raw error logger.');
    assert.ok(f.events.some((event: any) => event.code === 'second_look_failed'));
    assert.doesNotMatch(JSON.stringify(f.events) + next.text, /PRIVATE_SQL_DETAIL/);
  } finally { console.error = saved; }
}));

test('Review input strips unknown fields/options while rejecting missing, wrong and out-of-range values', options, () => fixture(async f => {
  for (const body of ['{', 'null', '{}', JSON.stringify(input('')), JSON.stringify(input('short')), JSON.stringify({ report: REPORT }), JSON.stringify({ report: REPORT, options: { secondLook: 'true', majorEditsOnly: true } }), JSON.stringify(input('x'.repeat(100001)))]) {
    const old = await f.h.route('review').POST(new Request('https://frontend.invalid/api/review', { method: 'POST', body })); await f.h.flush();
    const next = await post(f.port, body); assert.equal(next.status, old.status); assert.deepEqual(next.body, await old.json());
  }
  assert.equal(f.h.providerCalls.length, 0);
  const result = await post(f.port, { ...input(), userId: USER_B, options: { ...input().options, unrelated: true } });
  assert.equal(result.status, 200); assert.equal(ledger(f.h).user_id, USER_A);
  for (const report of ['x'.repeat(20), 'é'.repeat(100000), '\u0001'.repeat(100000)]) assert.equal((await post(f.port, input(report))).status, 200);
}));
test('Shared byte/UTF-8/content-type/body-encoding and Review method policies remain bounded', options, () => fixture(async f => {
  const text = JSON.stringify(input()); const padded = text + ' '.repeat(IMPRESSION_BODY_LIMIT - Buffer.byteLength(text));
  assert.equal((await post(f.port, padded)).status, 200);
  assert.equal((await request(f.port, '/api/review', ['Authorization: Bearer a', 'Content-Length: ' + (IMPRESSION_BODY_LIMIT + 1)], 'POST')).status, 413);
  assert.equal((await post(f.port, input(), 'a', ['Content-Encoding: gzip'])).status, 415);
  for (const contentType of ['', 'Content-Type: text/plain']) {
    const bom = '\uFEFF' + text;
    assert.equal((await request(f.port, '/api/review', ['Authorization: Bearer a', 'Content-Length: ' + Buffer.byteLength(bom), ...(contentType ? [contentType] : [])], 'POST', bom)).status, 200);
  }
  const wrong = await request(f.port, '/api/review'); assert.equal(wrong.status, 405); assert.equal(wrong.headers.allow, 'POST');
  assert.equal((await request(f.port, '/api/learn')).status, 405);
  const feedbackMethod = await request(f.port, '/api/feedback'); assert.equal(feedbackMethod.status, 405); assert.equal(feedbackMethod.headers.allow, 'POST');
  assert.equal((await request(f.port, '/api/becqi')).status, 405);
  for (const path of ['/api/unknown', '/api/review/']) assert.equal((await request(f.port, path)).status, 404);
  assert.equal((await post(f.port, input(), 'a', ['X-Becquerel-Trace-ID: too long with clinical text'])).status, 400);
  assert.equal((await post(f.port, input(), 'a', ['X-Becquerel-Trace-ID: ' + 'a'.repeat(129)])).status, 400);
}));
test('Review rejects missing, duplicate, invalid, expired and inactive membership before clinical effects', options, () => fixture(async f => {
  for (const headers of [[], ['Authorization: Basic a'], ['Authorization: Bearer a', 'authorization: Bearer b'], ['Authorization: Bearer a, Bearer b']]) assert.equal((await request(f.port, '/api/review', headers, 'POST')).status, 401);
  f.deps.verifyToken = async () => ({ data: { user: null }, error: new AuthApiError('Synthetic expired credential', 401, 'bad_jwt') });
  assert.equal((await post(f.port, input())).status, 401);
  f.deps.verifyToken = async () => ({ data: { user: { id: USER_A, email: 'unapproved@example.invalid' } as User }, error: null });
  assert.equal((await post(f.port, input())).status, 403);
  f.deps.verifyToken = async () => ({ data: { user: { id: USER_A, email: 'member0@example.invalid' } as User }, error: null });
  f.h.tables.allowed_users[0].is_active = false; assert.equal((await post(f.port, input())).status, 403);
  assert.equal(f.h.providerCalls.length, 0); assert.equal(f.h.tables.review_events.length, 0); assert.equal(f.h.tables.member_api_requests.length, 0);
}));
test('Provider/schema failures preserve legacy 400 and captured usage, without Second Look effects', options, () => fixture(async f => {
  for (const fail of ['provider', 'schema']) {
    f.model = async params => { if (fail === 'provider') throw new Error('PRIVATE_PROVIDER'); return { ...(await f.h.provider(params)), output_parsed: { invalid: true } }; };
    const old = await f.h.call('review', input()); await f.h.flush();
    const next = await post(f.port, input()); assert.equal(next.status, old.status); assert.deepEqual(next.body, await old.json());
  }
  await f.backend.application.drain(); assert.equal(f.h.tables.review_events.length, 0);
  assert.equal(f.h.tables.member_model_usage.length, 2); assert.ok(f.h.tables.member_api_requests.every(row => row.outcome === 'failed' && row.model_calls === 1));
}));
test('Repeated effective operation IDs reuse domain events/exposures but not model or ledger calls', options, () => fixture(async f => {
  f.model = async params => ({ ...(await f.h.provider(params)), output_parsed: { ...REVIEW, secondLook: [suggestion()] } });
  const a = await post(f.port, input(), 'a', ['X-Becquerel-Trace-ID: stable-synthetic-operation']);
  const b = await post(f.port, input(), 'a', ['X-R-AID-Trace-ID: stable-synthetic-operation']);
  assert.equal(a.status, 200); assert.equal(b.status, 200);
  assert.equal((a.body as any).secondLook[0].feedbackId, (b.body as any).secondLook[0].feedbackId);
  assert.equal(f.h.tables.review_events.length, 1); assert.equal(f.h.tables.second_look_exposures.length, 1);
  await f.backend.application.drain(); assert.equal(f.h.tables.member_api_requests.length, 2); assert.equal(f.h.tables.member_model_usage.length, 2);
  assert.equal((await post(f.port, input())).status, 200); assert.equal((await post(f.port, input())).status, 200);
  assert.equal(f.h.tables.review_events.length, 3, 'Same report in distinct reviews must not be suppressed.');
}));
for (const [sameUser, reverse] of [[true, false], [true, true], [false, false], [false, true]]) test('Concurrent Review ownership/model/usage isolation; same user=' + sameUser + ', reverse=' + reverse, options, () => fixture(async f => {
  const entered = [deferred(), deferred()], gates = [deferred(), deferred()];
  f.model = async params => { const n = params.input[1].content.includes('SYNTHETIC_B') ? 1 : 0; entered[n].resolve(); await gates[n].promise; return { ...(await f.h.provider(params)), output_parsed: { ...REVIEW, secondLook: [suggestion('synthetic_check_' + n)] }, usage: { input_tokens: n ? 200 : 100, output_tokens: n ? 40 : 20, input_tokens_details: { cached_tokens: 10 } } }; };
  const pending = [post(f.port, input(REPORT), 'a'), post(f.port, input(REPORT + ' SYNTHETIC_B'), sameUser ? 'a' : 'b')];
  try {
    await within(Promise.all(entered.map(gate => gate.promise))); const first = reverse ? 0 : 1; gates[first].resolve(); const firstResult = await pending[first]; gates[1 - first].resolve(); const secondResult = await pending[1 - first]; const [a, b] = first === 0 ? [firstResult, secondResult] : [secondResult, firstResult];
    assert.equal(a.status, 200); assert.equal(b.status, 200); assertOwnership(f.h, a.body); assertOwnership(f.h, b.body, sameUser ? USER_A : USER_B);
    await f.backend.application.drain();
    for (const row of f.h.tables.member_model_usage) {
      const owner = f.h.tables.member_api_requests.find(req => req.id === row.request_id)!.user_id;
      assert.equal(owner, sameUser || row.input_tokens === 100 ? USER_A : USER_B);
    }
  } finally { gates.forEach(gate => gate.resolve()); await Promise.allSettled(pending); }
}));

function openReview(port: number, payload = input(), token = 'a') {
  const body = JSON.stringify(payload);
  const conn = openHttp(port, `POST /api/review HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer ${token}\r\nContent-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
  const observed = conn.response.catch(() => {}); return { ...conn, observed };
}
for (const [table, method, phase] of [['second_look_concept_aliases', 'GET', 'read'], ['second_look_concepts', 'POST', 'catalog'], ['rpc/persist_second_look_review', 'POST', 'before_acceptance'], ['rpc/persist_second_look_review', 'POST', 'after_commit']]) test('Cancellation observes atomic outcome and stops later steps: ' + phase, options, () => fixture(async f => {
  f.model = async params => ({ ...(await f.h.provider(params)), output_parsed: { ...REVIEW, secondLook: [suggestion()] } });
  const entered = deferred<AbortSignal>(), release = deferred();
  globalThis.fetch = async (url, init) => {
    const req = new Request(url, init);
    const target = new URL(req.url).pathname === '/rest/v1/' + table && req.method === method;
    if (target && phase === 'before_acceptance') { entered.resolve(req.signal); await release.promise; req.signal.throwIfAborted(); }
    const result = await f.h.fetch(req);
    if (target && phase !== 'before_acceptance') { entered.resolve(req.signal); await release.promise; }
    return result;
  };
  const conn = openReview(f.port);
  try {
    const signal = await within(entered.promise); const aborted = new Promise<void>(resolve => signal.addEventListener('abort', () => resolve(), { once: true }));
    conn.socket.destroy(new Error('Synthetic disconnect')); await conn.observed; await within(aborted);
    assert.ok(f.backend.application.pendingWork() > 0); release.resolve(); await within(f.backend.application.drain());
    assert.equal(ledger(f.h).outcome, 'failed'); assert.equal(ledger(f.h).failure_category, 'client_disconnect');
    assert.equal(f.h.tables.member_model_usage.length, 1);
    const committed = phase === 'after_commit' ? 1 : 0;
    assert.equal(f.h.tables.review_events.length, committed); assert.equal(f.h.tables.second_look_exposures.length, committed); assert.equal(f.h.tables.second_look_user_utility_state.length, committed);
    if (phase === 'catalog') assert.equal(f.h.tables.second_look_concepts.length, 1);
  } finally { release.resolve(); await conn.observed; }
}));
test('A failing atomic persistence operation remains tracked until its dependent work settles', options, () => fixture(async f => {
  f.model = async params => ({ ...(await f.h.provider(params)), output_parsed: { ...REVIEW, secondLook: [suggestion('first_check'), suggestion('second_check')] } });
  const entered = deferred(), release = deferred(); let done = false;
  f.h.persistenceStage = async stage => { if (stage === 'exposures') { entered.resolve(); await release.promise; throw new Error('Synthetic transaction failure'); } };
  const pending = post(f.port, input()).then(value => { done = true; return value; });
  try {
    await within(entered.promise); assert.equal(done, false); assert.ok(f.backend.application.pendingWork() > 0); release.resolve(); assert.equal((await pending).status, 200);
    assert.equal(f.h.tables.review_events.length, 0); assert.equal(f.h.tables.second_look_exposures.length, 0); assert.equal(f.h.tables.second_look_user_utility_state.length, 0);
  } finally { release.resolve(); await pending; }
}));
test('Client disconnect during parsing and a cancelled validated report cannot start inference', options, () => fixture(async f => {
  const authorized = deferred(); const policy = f.deps.authorizeUser;
  f.deps.authorizeUser = async (...args) => { const result = await policy(...args); authorized.resolve(); return result; };
  const conn = openHttp(f.port, 'POST /api/review HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer a\r\nContent-Length: 1000\r\n\r\n{"report":');
  const observed = conn.response.catch(() => {}); await within(authorized.promise); conn.socket.destroy(new Error('Synthetic disconnect')); await observed; await within(f.backend.application.drain());
  const controller = new AbortController(); controller.abort();
  await assert.rejects(requireLocal('./lib/review/service.ts').reviewReport(input(), false, undefined, undefined, controller.signal));
  assert.equal(f.h.providerCalls.length, 0);
}));
test('Review authentication deadline cannot start model or Second Look operations', options, () => fixture(async f => {
  const entered = deferred(); f.deps.verifyToken = async (_token, signal) => cancelled(signal!, entered);
  const response = await post(f.port, input()); assert.equal(response.status, 503); assert.equal((response.body as any).error.code, 'authentication_timeout');
  assert.equal(f.h.providerCalls.length, 0); assert.equal(f.h.tables.review_events.length, 0);
}, { authenticationDeadlineMs: 30 }));
test('Review inference deadline aborts provider work and records failure without invented tokens', options, () => fixture(async f => {
  const entered = deferred(); f.model = async (_params, signal) => cancelled(signal!, entered);
  const response = await post(f.port, input()); assert.equal(response.status, 504); assert.equal((response.body as any).error.code, 'review_timeout');
  await f.backend.application.drain(); assert.equal(ledger(f.h).failure_category, 'review_timeout'); assert.equal(f.h.tables.member_model_usage.length, 0);
}, { reviewDeadlineMs: 30 }));
test('Provider finishing after disconnect retains usage and cannot start Second Look', options, () => fixture(async f => {
  const entered = deferred<AbortSignal>(), release = deferred();
  f.model = async (params, signal) => { entered.resolve(signal!); await release.promise; return { ...(await f.h.provider(params)), output_parsed: { ...REVIEW, secondLook: [suggestion()] } }; };
  const conn = openReview(f.port);
  try {
    const signal = await within(entered.promise); const aborted = new Promise<void>(resolve => signal.addEventListener('abort', () => resolve(), { once: true }));
    conn.socket.destroy(new Error('Synthetic disconnect')); await conn.observed; await aborted; release.resolve(); await within(f.backend.application.drain());
    assert.equal(f.h.tables.member_model_usage.length, 1); assert.equal(f.h.tables.second_look_concepts.length, 0); assert.equal(ledger(f.h).outcome, 'failed');
  } finally { release.resolve(); await conn.observed; }
}));
for (const forced of [false, true]) test('Review shutdown tracks accepted exposure writes; forced=' + forced, options, () => fixture(async f => {
  f.model = async params => ({ ...(await f.h.provider(params)), output_parsed: { ...REVIEW, secondLook: [suggestion()] } });
  const entered = deferred(), release = deferred();
  globalThis.fetch = async (url, init) => { const req = new Request(url, init); const result = await f.h.fetch(req); if (new URL(req.url).pathname.endsWith('/rpc/persist_second_look_review') && req.method === 'POST') { entered.resolve(); await release.promise; } return result; };
  const pending = post(f.port, input()).catch(() => null);
  try {
    await within(entered.promise); const shutdown = f.backend.shutdown();
    if (forced) { assert.equal((await within(shutdown)).forced, true); assert.ok(f.backend.application.pendingWork() > 0); }
    release.resolve(); const result = await pending; assert.equal((await shutdown).forced, forced); await within(f.backend.application.drain());
    assert.equal(f.h.tables.second_look_exposures.length, 1); assert.equal(f.h.tables.member_model_usage.length, 1);
    assert.equal(ledger(f.h).outcome, forced ? 'failed' : 'success'); if (!forced) assert.equal(result!.status, 200);
  } finally { release.resolve(); await pending; }
}, { shutdownGraceMs: forced ? 30 : 1000 }));
test('Concurrent cancelled and successful users cannot exchange exposure or usage ownership', options, () => fixture(async f => {
  const entered = deferred<AbortSignal>(), release = deferred();
  f.model = async params => ({ ...(await f.h.provider(params)), output_parsed: { ...REVIEW, secondLook: [suggestion(params.input[1].content.includes('SYNTHETIC_B') ? 'user_b_check' : 'user_a_check')] } });
  globalThis.fetch = async (url, init) => {
    const req = new Request(url, init);
    const userAExposure = new URL(req.url).pathname.endsWith('/rpc/persist_second_look_review') && req.method === 'POST' && (await req.clone().json()).p_user_id === USER_A;
    const result = await f.h.fetch(req);
    if (userAExposure) { entered.resolve(init!.signal!); await release.promise; }
    return result;
  };
  const conn = openReview(f.port);
  try {
    const signal = await within(entered.promise); const b = await post(f.port, input(REPORT + ' SYNTHETIC_B'), 'b'); assert.equal(b.status, 200); assertOwnership(f.h, b.body, USER_B);
    const aborted = new Promise<void>(resolve => signal.addEventListener('abort', () => resolve(), { once: true })); conn.socket.destroy(new Error('Synthetic disconnect')); await conn.observed; await aborted;
    release.resolve(); await within(f.backend.application.drain());
    assert.equal(f.h.tables.member_api_requests.find(row => row.user_id === USER_A)!.outcome, 'failed'); assert.equal(f.h.tables.member_api_requests.find(row => row.user_id === USER_B)!.outcome, 'success');
    assert.equal(f.h.tables.member_model_usage.length, 2);
  } finally { release.resolve(); await conn.observed; }
}));
test('One user Second Look failure does not prevent another user successful persistence', options, () => fixture(async f => {
  f.model = async params => ({ ...(await f.h.provider(params)), output_parsed: { ...REVIEW, secondLook: [suggestion()] } });
  globalThis.fetch = async (url, init) => { const req = new Request(url, init); if (new URL(req.url).pathname.endsWith('/rpc/persist_second_look_review') && req.method === 'POST' && (await req.clone().json()).p_user_id === USER_A) return Response.json({ message: 'Synthetic isolated database error' }, { status: 400 }); return f.h.fetch(req); };
  const [a, b] = await Promise.all([post(f.port, input(), 'a'), post(f.port, input(), 'b')]);
  assert.equal(a.status, 200); assert.equal(b.status, 200); assertOwnership(f.h, b.body, USER_B); assert.equal(f.h.tables.second_look_exposures.length, 1);
}));
test('Global legacy operation-ID collision never reads or writes another user exposure', options, () => fixture(async f => {
  f.model = async params => ({ ...(await f.h.provider(params)), output_parsed: { ...REVIEW, secondLook: [suggestion()] } });
  const trace = ['X-Becquerel-Trace-ID: shared-synthetic-operation'];
  const a = await post(f.port, input(), 'a', trace); const b = await post(f.port, input(), 'b', trace);
  assert.equal(a.status, 200); assert.equal(b.status, 200);
  assert.equal(f.h.tables.review_events.length, 2); assert.equal(f.h.tables.second_look_exposures.length, 2);
  assert.notEqual((a.body as any).secondLook[0].feedbackId, (b.body as any).secondLook[0].feedbackId);
  assertOwnership(f.h, a.body, USER_A); assertOwnership(f.h, b.body, USER_B);
  assert.ok(!f.events.some((event: any) => event.code === 'second_look_failed'));
}));
test('Review accounting failure remains fail-open with sanitized diagnostics', options, () => fixture(async f => {
  const saved = console.error, messages: unknown[][] = []; console.error = (...args) => messages.push(args);
  try { f.h.failures.add('member_model_usage'); assert.equal((await post(f.port, input())).status, 200); await f.backend.application.drain(); assert.deepEqual(messages, [['Member analytics persistence failed; usage may be incomplete.']]); }
  finally { console.error = saved; }
}));

function clinicalCalls(h: RouteHarness) {
  return h.calls.filter(call => call.table.startsWith('second_look_') || call.table === 'review_events' || call.table === 'rpc/persist_second_look_review').map(call => canonical(h, { ...call, query: call.query.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, '<query-uuid>') }));
}

test('Review service/model clinical source remains frozen outside exact optional transport additions', options, async () => {
  const original = JSON.parse(await readFile('docs/azure-migration/source-fingerprints.json', 'utf8')).files;
  for (const path of ['lib/review/service.ts', 'lib/ai/review.ts']) {
    const normalized = (await readFile(path, 'utf8')).replace('config?: ReviewRunConfig, signal?: AbortSignal)', 'config?: ReviewRunConfig)')
      .replace('    signal?.throwIfAborted();\n', '').replace('  signal?.throwIfAborted();\n', '')
      .replace('}, onTelemetry, config, signal);', '}, onTelemetry, config);')
      .replace('  }, ...(signal ? [{ signal }] : [])), modelTimingMetadata);', '  }), modelTimingMetadata);');
    assert.equal(createHash('sha256').update(normalized).digest('hex'), original[path], path);
  }
});
test('Second Look complete module stays frozen outside transport and exact operation resolver replacement', options, async () => {
  const current = (await readFile('lib/second-look/phase1.ts', 'utf8')).replace('console.error("second_look_persistence_failed");', 'console.error("Second Look Phase I analytics failed; returning the clinical review unchanged.", error);').split(/(?<=\n)/);
  const delta = JSON.parse(await readFile('tests/migration/fixtures/second-look-transaction-delta.json', 'utf8'));
  for (const part of [...delta].reverse()) {
    assert.equal(current.slice(part.afterStart, part.afterStart + part.afterLength).join(''), part.after);
    current.splice(part.afterStart, part.afterLength, ...part.before.split(/(?<=\n)/).filter(Boolean));
  }
  const source = current.join('');
  const prior = JSON.parse(await readFile('docs/azure-migration/task4c1-operation-fingerprints.json', 'utf8')).files['lib/second-look/phase1.ts'];
  assert.equal(createHash('sha256').update(source).digest('hex'), prior);
  const identity = JSON.parse(await readFile('tests/migration/fixtures/review-event-identity.json', 'utf8'));
  assert.ok(source.includes(identity.after));
  const normalized = source.replace(identity.after, identity.before)
    .replace('export type SecondLookTransport = { signal?: AbortSignal; onError?: (error: unknown) => void };\n\n', '')
    .replace('  transport?: SecondLookTransport,\n', '')
    .replace('    transport?.signal?.throwIfAborted();\n', '')
    .replaceAll('  transport?.signal?.throwIfAborted();\n', '')
    .replace('() => apply(response, input, transport?.signal)', '() => apply(response, input)')
    .replace('    if (transport?.onError) { transport.onError(error); return; }\n', '')
    .replace('  signal?: AbortSignal,\n', '').replace('  signal?.throwIfAborted();\n', '')
    .replace('createAdminClient(signal)', 'createAdminClient()')
    .replace('  const pendingWrites = selected.map(async candidate => {', '  await Promise.all(selected.map(async candidate => {')
    .replace(`  });
  if (signal) {
    // Observe every already-started sibling before releasing request tracking.
    // Cancellation still cannot roll back a mutation accepted remotely.
    const settled = await Promise.allSettled(pendingWrites);
    const failed = settled.find((value): value is PromiseRejectedResult => value.status === "rejected");
    if (failed) throw failed.reason;
    signal.throwIfAborted();
  } else await Promise.all(pendingWrites);`, '  }));');
  const original = JSON.parse(await readFile('docs/azure-migration/source-fingerprints.json', 'utf8')).files['lib/second-look/phase1.ts'];
  assert.equal(createHash('sha256').update(normalized).digest('hex'), original);
});
test('Synthetic Review HTTP duration and stage timing contain operational numbers only', options, () => fixture(async f => {
  f.model = async params => ({ ...(await f.h.provider(params)), output_parsed: { ...REVIEW, secondLook: [suggestion()] } });
  const samples = [];
  let authStarted = 0, authMs = 0;
  const verify = f.deps.verifyToken, mapping = f.deps.mappingPermission;
  f.deps.verifyToken = async (...args) => { authStarted = performance.now(); return verify(...args); };
  f.deps.mappingPermission = async (...args) => { const value = await mapping(...args); authMs = performance.now() - authStarted; return value; };
  for (let n = 0; n < 10; n++) {
    const start = performance.now(); const result = await post(f.port, input()); const total = performance.now() - start;
    assert.equal(result.status, 200);
    samples.push({ totalLocalHttpMs: total, fullAuthorizationWithDoublesMs: authMs, ...Object.fromEntries([...result.headers['server-timing'].matchAll(/([a-z0-9_]+);dur=([0-9.]+)/g)].map(([, name, value]) => [name, Number(value)])) });
  }
  await f.backend.application.drain(); await writeFile('/tmp/task4c2-http-timing.json', JSON.stringify({ environment: 'Node24/macOS loopback synthetic verifier/provider/REST; no live model latency', samples }, null, 2) + '\n');
}));

test('Concurrent retries with the same legacy operation identity preserve exposure uniqueness', options, () => fixture(async f => {
  const entered = deferred(), release = deferred(); let count = 0;
  f.model = async params => { count++; if (count === 2) entered.resolve(); await release.promise; return { ...(await f.h.provider(params)), output_parsed: { ...REVIEW, secondLook: [suggestion()] } }; };
  const pending = [post(f.port, input(), 'a', ['X-Becquerel-Trace-ID: concurrent-stable-operation']), post(f.port, input(), 'a', ['X-Becquerel-Trace-ID: concurrent-stable-operation'])];
  try {
    await within(entered.promise); release.resolve(); const [a,b] = await Promise.all(pending); assert.equal(a.status,200); assert.equal(b.status,200);
    assert.equal((a.body as any).secondLook[0].feedbackId, (b.body as any).secondLook[0].feedbackId);
    assert.equal(f.h.tables.review_events.length,1); assert.equal(f.h.tables.second_look_exposures.length,1); assert.equal(f.h.tables.second_look_concepts.length,1);
    await f.backend.application.drain(); assert.equal(f.h.tables.member_api_requests.length,2); assert.equal(f.h.tables.member_model_usage.length,2);
  } finally { release.resolve(); await Promise.allSettled(pending); }
}));

for (const concurrent of [false, true]) test('User-scoped identical operation IDs persist independently; concurrent=' + concurrent, options, () => fixture(async f => {
  const entered = deferred(), release = deferred(); let count = 0;
  f.model = async params => { if (concurrent) { if (++count === 2) entered.resolve(); await release.promise; } return { ...(await f.h.provider(params)), output_parsed: { ...REVIEW, secondLook: [suggestion()] } }; };
  const headers = ['X-Becquerel-Trace-ID: BECQUEREL-LATENCY-ABC123'];
  const a = post(f.port, { ...input(), userId: USER_B }, 'a', headers);
  let b: ReturnType<typeof post> | undefined;
  try {
    if (!concurrent) await a;
    b = post(f.port, { ...input(), userId: USER_A }, 'b', headers);
    if (concurrent) await within(entered.promise);
    release.resolve();
    const [aa, bb] = await Promise.all([a, b]);
    assertOwnership(f.h, aa.body, USER_A); assertOwnership(f.h, bb.body, USER_B);
    assert.notEqual((aa.body as any).secondLook[0].feedbackId, (bb.body as any).secondLook[0].feedbackId);
    assert.equal(f.h.tables.review_events.length, 2); assert.equal(f.h.tables.second_look_exposures.length, 2);
    const retry = await post(f.port, input(), 'b', headers);
    assert.equal((retry.body as any).secondLook[0].feedbackId, (bb.body as any).secondLook[0].feedbackId);
    await f.backend.application.drain(); assert.equal(f.h.tables.member_api_requests.length, 3); assert.equal(f.h.tables.member_model_usage.length, 3);
    const owners = f.h.tables.member_model_usage.map(usage => f.h.tables.member_api_requests.find(row => row.id === usage.request_id)?.user_id).sort();
    assert.deepEqual(owners, [USER_A, USER_B, USER_B].sort());
    assert.ok(!f.events.some((event: any) => event.code === 'second_look_failed'));
  } finally { release.resolve(); await Promise.allSettled([a, ...(b ? [b] : [])]); }
}));

test('Legacy and standalone share owned operation identity; partial exposure failure retry completes the original event', options, () => fixture(async f => {
  f.model = async params => ({ ...(await f.h.provider(params)), output_parsed: { ...REVIEW, secondLook: [suggestion()] } });
  const operation = 'legacy-partial-operation'; const headers = { 'X-Becquerel-Trace-ID': operation };
  f.h.failures.add('second_look_exposures');
  const saved = console.error, messages: unknown[][] = []; console.error = (...args) => messages.push(args);
  try { assert.equal((await f.h.call('review', input(), 'POST', headers)).status, 200); }
  finally { console.error = saved; }
  assert.equal(messages.length, 1); assert.match(String(messages[0][0]), /second_look_persistence_failed/);
  assert.equal(f.h.tables.review_events.length, 0);
  f.h.failures.clear();
  const result = await post(f.port, input(), 'a', ['X-Becquerel-Trace-ID: ' + operation]);
  assertOwnership(f.h, result.body); assert.equal(f.h.tables.review_events.length, 1);
  f.h.member(USER_B);
  const b = await f.h.call('review', input(), 'POST', headers); assertOwnership(f.h, await b.json(), USER_B);
  assert.equal(f.h.tables.review_events.length, 2);
}));

test('Disconnect after event commit retains owned identity for retry without leaking work', options, () => fixture(async f => {
  const committed = deferred(), stopped = deferred(); let intercept = true;
  f.model = async params => ({ ...(await f.h.provider(params)), output_parsed: { ...REVIEW, secondLook: [suggestion()] } });
  globalThis.fetch = async (input, init) => {
    const req = new Request(input, init); const response = await f.h.fetch(req);
    if (intercept && new URL(req.url).pathname.endsWith('/rpc/persist_second_look_review')) {
      intercept = false; committed.resolve();
      try { await cancelled(req.signal, deferred()); } finally { stopped.resolve(); }
    }
    return response;
  };
  const body = JSON.stringify(input());
  const conn = openHttp(f.port, `POST /api/review HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer a\r\nX-Becquerel-Trace-ID: interrupted-synthetic-operation\r\nContent-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
  const observed = conn.response.catch(() => undefined);
  try {
    await within(committed.promise); conn.socket.destroy(new Error('Synthetic disconnect')); await within(stopped.promise); await observed; await f.backend.application.drain();
    assert.equal(f.h.tables.review_events.length, 1); const id = f.h.tables.review_events[0].id;
    const retry = await post(f.port, input(), 'a', ['X-Becquerel-Trace-ID: interrupted-synthetic-operation']);
    assertOwnership(f.h, retry.body); assert.equal(f.h.tables.review_events.length, 1); assert.equal(f.h.tables.review_events[0].id, id);
  } finally { conn.socket.destroy(new Error('Synthetic cleanup')); await observed; }
}));

async function actualSqlPersistence(f: { h: RouteHarness }, run: (db: import('@electric-sql/pglite').PGlite) => Promise<void>) {
  const { PGlite } = await import('@electric-sql/pglite');
  const { initializeSecondLookDatabase } = await import('./helpers/second-look-database');
  const db = new PGlite(); const previous = f.h.rpc;
  try {
    await initializeSecondLookDatabase(db);
    f.h.rpc = async (name, body) => {
      assert.equal(name, 'persist_second_look_review');
      // Mirror only independently committed synthetic catalog prerequisites. The
      // actual event/exposure/utility writes below execute the production SQL.
      for (const row of f.h.tables.second_look_concepts) await db.query("insert into second_look_concepts(id,concept_key,display_name,default_severity) values($1,$2,$3,$4) on conflict(concept_key) do nothing", [row.id, row.concept_key, row.display_name ?? 'Synthetic concept', row.default_severity ?? 'high']);
      const value = (await db.query<{ result: any }>('select persist_second_look_review($1,$2,$3,$4,$5,$6,$7::jsonb,$8::timestamptz) result', [body.p_user_id, body.p_operation_id, body.p_canonical_study_type, body.p_modality, body.p_body_region, body.p_context_tags, JSON.stringify(body.p_exposures), body.p_seen_at])).rows[0].result;
      for (const table of ['review_events', 'second_look_exposures', 'second_look_user_utility_state']) f.h.tables[table] = (await db.query<Record<string, any>>('select * from ' + table)).rows;
      return value;
    };
    await run(db);
  } finally { f.h.rpc = previous; await db.close(); }
}

test('Legacy and standalone actual SQL parity preserves clinical values, owned IDs, feedback and accounting', options, () => fixture(async f => actualSqlPersistence(f, async db => {
  f.model = async params => ({ ...(await f.h.provider(params)), output_parsed: { ...REVIEW, secondLook: [suggestion()] } });
  const headers = { 'X-Becquerel-Trace-ID': 'actual-sql-parity-operation' };
  const old = await f.h.call('review', input(), 'POST', headers); const oldBody = await old.json(); await f.h.flush();
  const next = await post(f.port, input(), 'a', ['X-Becquerel-Trace-ID: actual-sql-parity-operation']); await f.backend.application.drain();
  assert.equal(old.status, 200); assert.equal(next.status, 200); assert.deepEqual(next.body, oldBody);
  assert.deepEqual(f.h.providerCalls[0], f.h.providerCalls[1]); assertOwnership(f.h, next.body);
  assert.equal(f.h.tables.review_events.length, 1); assert.equal(f.h.tables.second_look_exposures.length, 1); assert.equal(f.h.tables.second_look_user_utility_state.length, 1);
  await db.query("select record_second_look_feedback($1,$2,$3,'useful')", [USER_A, (next.body as any).secondLook[0].feedbackId, crypto.randomUUID()]);
  assert.equal((await db.query('select * from second_look_feedback_events')).rows.length, 1);
  assert.equal(f.h.tables.member_api_requests.length, 2); assert.equal(f.h.tables.member_model_usage.length, 2);
})));

for (const transport of ['legacy', 'standalone']) test('Actual SQL commit followed by lost ' + transport + ' response is safely reconciled on explicit retry', options, () => fixture(async f => actualSqlPersistence(f, async db => {
  f.model = async params => ({ ...(await f.h.provider(params)), output_parsed: { ...REVIEW, secondLook: [suggestion()] } });
  const rpc = f.h.rpc; let lose = true;
  f.h.rpc = async (...args) => { const result = await rpc(...args); if (lose) { lose = false; throw new Error('Synthetic response lost AFTER commit'); } return result; };
  const headers = { 'X-Becquerel-Trace-ID': 'uncertain-commit-operation' };
  const saved = console.error, messages: unknown[][] = []; console.error = (...args) => messages.push(args);
  let first: any;
  try { first = transport === 'legacy' ? await (await f.h.call('review', input(), 'POST', headers)).json() : (await post(f.port, input(), 'a', ['X-Becquerel-Trace-ID: uncertain-commit-operation'])).body; }
  finally { console.error = saved; }
  await f.h.flush();
  assert.equal(messages.length, transport === 'legacy' ? 1 : 0);
  const committed = (await db.query<{ id: string }>('select id from second_look_exposures')).rows[0].id;
  assert.notEqual(first.secondLook[0].feedbackId, committed, 'Fail-open does not invent receipt of an unknown committed ID.');
  const retry = await post(f.port, input(), 'a', ['X-Becquerel-Trace-ID: uncertain-commit-operation']); await f.backend.application.drain();
  assert.equal((retry.body as any).secondLook[0].feedbackId, committed); assertOwnership(f.h, retry.body);
  assert.equal((await db.query('select * from review_events')).rows.length, 1); assert.equal((await db.query('select * from second_look_exposures')).rows.length, 1); assert.equal((await db.query('select * from second_look_user_utility_state')).rows.length, 1);
  assert.equal(f.h.providerCalls.length, 2, 'Only explicit requests invoke the model; no persistence failure replays it.');
  assert.equal(f.h.tables.member_model_usage.length, 2);
})));

for (const sameUser of [false, true]) test('Overlapping HTTP callers use actual SQL; duplicate operation same user=' + sameUser, options, () => fixture(async f => actualSqlPersistence(f, async db => {
  const entered = deferred(), release = deferred(); let count = 0;
  f.model = async params => { if (++count === 2) entered.resolve(); await release.promise; return { ...(await f.h.provider(params)), output_parsed: { ...REVIEW, secondLook: [suggestion()] } }; };
  const pending = [post(f.port, input(), 'a', ['X-Becquerel-Trace-ID: sql-concurrent-operation']), post(f.port, input(), sameUser ? 'a' : 'b', ['X-Becquerel-Trace-ID: sql-concurrent-operation'])];
  try {
    await within(entered.promise); release.resolve(); const [a,b] = await Promise.all(pending);
    assert.equal(a.status, 200); assert.equal(b.status, 200);
    assertOwnership(f.h, a.body, USER_A); assertOwnership(f.h, b.body, sameUser ? USER_A : USER_B);
    assert.equal((await db.query('select * from review_events')).rows.length, sameUser ? 1 : 2);
    assert.equal((await db.query('select * from second_look_exposures')).rows.length, sameUser ? 1 : 2);
    if (sameUser) assert.equal((a.body as any).secondLook[0].feedbackId, (b.body as any).secondLook[0].feedbackId);
    else assert.notEqual((a.body as any).secondLook[0].feedbackId, (b.body as any).secondLook[0].feedbackId);
  } finally { release.resolve(); await Promise.allSettled(pending); }
})));

test('Disconnect after actual SQL commit retains complete linked state and original feedback ID on retry', options, () => fixture(async f => actualSqlPersistence(f, async db => {
  f.model = async params => ({ ...(await f.h.provider(params)), output_parsed: { ...REVIEW, secondLook: [suggestion()] } });
  const entered = deferred(), aborted = deferred(); let intercept = true;
  globalThis.fetch = async (url, init) => {
    const req = new Request(url, init); const result = await f.h.fetch(req);
    if (intercept && new URL(req.url).pathname.endsWith('/rpc/persist_second_look_review')) {
      intercept = false; entered.resolve();
      try { await cancelled(req.signal, deferred()); } finally { aborted.resolve(); }
    }
    return result;
  };
  const payload = JSON.stringify(input());
  const conn = openHttp(f.port, `POST /api/review HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer a\r\nX-Becquerel-Trace-ID: actual-sql-disconnect-operation\r\nContent-Length: ${Buffer.byteLength(payload)}\r\n\r\n${payload}`);
  const observed = conn.response.catch(() => undefined);
  try {
    await within(entered.promise); const id = (await db.query<{ id: string }>('select id from second_look_exposures')).rows[0].id;
    conn.socket.destroy(new Error('Synthetic disconnect')); await observed; await within(aborted.promise); await f.backend.application.drain();
    assert.equal(ledger(f.h).outcome, 'failed');
    const retry = await post(f.port, input(), 'a', ['X-Becquerel-Trace-ID: actual-sql-disconnect-operation']);
    assert.equal((retry.body as any).secondLook[0].feedbackId, id);
    assert.equal(f.h.tables.review_events.length, 1); assert.equal(f.h.tables.second_look_exposures.length, 1); assert.equal(f.h.tables.second_look_user_utility_state.length, 1);
  } finally { conn.socket.destroy(new Error('Synthetic cleanup')); await observed; }
})));

test('Actual SQL ownership violation fails closed in both routes instead of using clinical fail-open', options, () => fixture(async f => actualSqlPersistence(f, async db => {
  f.model = async params => ({ ...(await f.h.provider(params)), output_parsed: { ...REVIEW, secondLook: [suggestion()] } });
  const header = 'sql-ownership-operation'; assert.equal((await post(f.port, input(), 'a', ['X-Becquerel-Trace-ID: ' + header])).status, 200);
  await db.query('update second_look_exposures set user_id=$1', [USER_B]);
  const legacy = await f.h.call('review', input(), 'POST', { 'X-Becquerel-Trace-ID': header });
  const node = await post(f.port, input(), 'a', ['X-Becquerel-Trace-ID: ' + header]);
  assert.equal(legacy.status, 400); assert.equal(node.status, 400); assert.deepEqual(node.body, await legacy.json());
  assert.ok(!f.events.some((event: any) => event.code === 'second_look_failed'));
  assert.equal((await db.query<{ user_id: string }>('select user_id from second_look_exposures')).rows[0].user_id, USER_B);
})));

test('Persistence uses one batched mutation RPC for one or four selected items', options, async () => {
  for (const count of [1, 4]) await fixture(async f => {
    f.model = async params => ({ ...(await f.h.provider(params)), output_parsed: { ...REVIEW, secondLook: Array.from({ length: count }, (_, i) => suggestion('batch_check_' + i)) } });
    const result = await post(f.port, input()); assert.equal(result.status, 200); assert.equal((result.body as any).secondLook.length, count);
    const calls = f.h.calls.filter(call => call.table === 'rpc/persist_second_look_review');
    assert.equal(calls.length, 1); assert.equal(calls[0].body.p_exposures.length, count);
    assert.ok(!f.h.calls.some(call => ['review_events', 'second_look_exposures', 'second_look_user_utility_state'].includes(call.table) && call.method !== 'GET'));
    assert.equal(f.h.calls.filter(call => ['second_look_user_utility_state', 'second_look_global_utility'].includes(call.table) && call.method === 'GET').length, 2);
  });
});
