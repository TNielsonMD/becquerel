import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { AuthApiError, type User } from '@supabase/supabase-js';
import type { BackendOptions } from '../../backend/src/lifecycle';
import { ensureAuthorizedProfile } from '../../lib/auth/authorization-policy';
import { canManageSecondLookCatalog } from '../../lib/second-look/catalog';
import { canManageRadiopaedia } from '../../lib/radiopaedia/topicMapping';
import { createLearnResolver, LearnGenerationTimeoutError } from '../../lib/learn/service';
import { RouteHarness, deferred, USER_A, USER_B, requireLocal } from './helpers/route-harness';
import { request, openHttp } from './backend/raw-http';

const options = { timeout: 15_000 };
const canonical = (topicKey: string) => ({ topicKey, title: 'Synthetic educational topic', associations: ['Synthetic association'], imagingPearls: ['Synthetic pearl'], mimics: [], managementImplications: [], boardPearl: null });
function resetLearnGraph() {
  for (const name of ['./lib/learn/topicRepository.ts', './lib/learn/service.ts', './app/api/learn/route.ts', './backend/src/routes/learn.ts', './backend/src/app.ts', './backend/src/lifecycle.ts']) delete requireLocal.cache[requireLocal.resolve(name)];
}
async function within<T>(work: Promise<T>, ms = 5000): Promise<T> {
  let timer!: ReturnType<typeof setTimeout>;
  try { return await Promise.race([work, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Test synchronization deadline exceeded.')), ms); })]); }
  finally { clearTimeout(timer); }
}
function aborted(signal: AbortSignal, entered = deferred()) {
  return new Promise<never>((_, reject) => {
    const abort = () => { signal.removeEventListener('abort', abort); reject(signal.reason); };
    signal.addEventListener('abort', abort, { once: true }); entered.resolve(); if (signal.aborted) abort();
  });
}
async function fixture<T>(run: (f: {
  h: RouteHarness; backend: ReturnType<typeof import('../../backend/src/lifecycle').createBackend>; port: number;
  deps: NonNullable<BackendOptions['authDependencies']>; events: unknown[];
  model: (params: any, signal?: AbortSignal) => Promise<any>;
  embedding: (params: any, signal?: AbortSignal) => Promise<any>;
}) => Promise<T>, config: BackendOptions = {}) {
  resetLearnGraph();
  const h = new RouteHarness().install();
  const originalProvider = h.provider;
  h.provider = async params => params.text.format.name === 'canonical_radiology_learning_topics'
    ? { ...(await originalProvider(params)), output_parsed: { topics: JSON.parse(params.input[1].content.split('\n').slice(1).join('\n')).map((d: any) => canonical(d.topicKey)) } }
    : originalProvider(params);
  h.tables.model_pricing[0].model = 'synthetic-learn';
  const deps: NonNullable<BackendOptions['authDependencies']> = {
    verifyToken: async token => ({ data: { user: { id: token === 'b' ? USER_B : USER_A, email: token === 'b' ? 'member1@example.invalid' : 'member0@example.invalid' } as User }, error: null }),
    authorizeUser: ensureAuthorizedProfile, developerPermission: canManageSecondLookCatalog, mappingPermission: canManageRadiopaedia,
  };
  const events: unknown[] = [];
  const backend = requireLocal('./backend/src/lifecycle.ts').createBackend({ ...config, authDependencies: deps, diagnostic: (event: unknown) => events.push(event) }) as ReturnType<typeof import('../../backend/src/lifecycle').createBackend>;
  const f = { h, backend, deps, events, port: 0, model: async (params: any, _signal?: AbortSignal) => h.provider(params), embedding: async (_params: any, _signal?: AbortSignal) => ({ model: 'synthetic-embedding', data: [{ embedding: Array(1536).fill(0) }], usage: { prompt_tokens: 1, total_tokens: 1 } }) };
  const client = requireLocal('./lib/ai/client.ts').getOpenAIClient();
  client.responses.parse = async (params: any, requestOptions?: { signal?: AbortSignal }) => {
    h.providerCalls.push(params);
    if (requestOptions) assert.deepEqual(Object.keys(requestOptions), ['signal']);
    return f.model(params, requestOptions?.signal);
  };
  const originalEmbedding = client.embeddings.create;
  client.embeddings.create = (params: any, requestOptions?: { signal?: AbortSignal }) => f.embedding(params, requestOptions?.signal);
  const { port } = await backend.listen(); f.port = port;
  const revoke = (await import('./backend/loopback-preload.mjs' as string)).allowBackendPort(port);
  try { const value = await run(f); await within(backend.application.drain()); return value; }
  finally { await backend.shutdown(); revoke(); client.embeddings.create = originalEmbedding; await h.close(); assert.equal(backend.application.pendingWork(), 0); }
}
function post(port: number, body: unknown = { topicKeys: ['synthetic_educational_topic'] }, token = 'a', extra: string[] = []) {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return request(port, '/api/learn', [...(token ? ['Authorization: Bearer ' + token] : []), 'Content-Length: ' + Buffer.byteLength(text), ...extra], 'POST', text);
}
function connection(port: number, key: string, token = 'a') {
  const text = JSON.stringify({ topicKeys: [key] });
  return openHttp(port, `POST /api/learn HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\nAuthorization: Bearer ${token}\r\nContent-Length: ${Buffer.byteLength(text)}\r\n\r\n${text}`);
}
function ledger(h: RouteHarness, userId = USER_A) { return h.tables.member_api_requests.find(row => row.user_id === userId)!; }
function normalized(row: Record<string, any>) {
  const { id, request_id, provider_response_id, started_at, finished_at, duration_ms, ...rest } = row; return rest;
}
function stableMappings(body: any) {
  if (body.suggestedReading) for (const item of body.suggestedReading) if (item.source === 'radiopaedia') {
    item.id = item.radiopaediaMappingId = `mapping:${item.matchedTopicKey}`; item.saveKey = `mapping:${item.matchedTopicKey}`;
  }
  return body;
}

const parityCases = [
  { name: 'seed', keys: ['cirrhosis'] },
  { name: 'multiple-seeds', keys: ['cirrhosis', 'renal_mass'] },
  { name: 'duplicate', keys: ['cirrhosis', 'cirrhosis'] },
  { name: 'canonical-normalization', keys: ['Cirrhosis'] },
  { name: 'missing', keys: ['synthetic_educational_topic'] },
  { name: 'multiple-missing', keys: ['synthetic_educational_topic', 'synthetic_other_topic'] },
  { name: 'durable', keys: ['synthetic_durable_topic'] },
  { name: 'durable-outage', keys: ['synthetic_educational_topic'], failure: 'knowledge_topics' },
  { name: 'catalog-outage', keys: ['cirrhosis'], failure: 'radiographics_articles' },
  { name: 'mapping-outage', keys: ['cirrhosis'], failure: 'radiopaedia_topic_mappings' },
  { name: 'catalog-results', keys: ['cirrhosis', 'renal_mass'], catalog: true },
  { name: 'embedding-fallback', keys: ['cirrhosis'], catalog: true, embeddingFailure: true },
  { name: 'search-fallback', keys: ['cirrhosis'], catalog: true, searchFailure: true },
  ...['candidate', 'verified', 'rejected'].flatMap(status => [false, true].map(manager => ({ name: `${status}-${manager}`, keys: ['cirrhosis'], status, manager }))),
  { name: 'provider-failure', keys: ['synthetic_educational_topic'], providerFailure: true },
  { name: 'schema-failure', keys: ['synthetic_educational_topic'], schemaFailure: true },
  { name: 'key-failure', keys: ['synthetic_educational_topic'], keyFailure: true },
];
for (const item of parityCases) test('Legacy/Node exact Learn JSON, model, usage and mapping parity: ' + item.name, options, async () => {
  const capture = (legacy: boolean) => fixture(async f => {
    if ('failure' in item) f.h.failures.add(item.failure!);
    if ('manager' in item) f.h.tables.allowed_users[0].can_manage_radiopaedia = item.manager;
    if ('catalog' in item) {
      f.h.tables.radiographics_articles.push({ id: '20000000-0000-4000-8000-000000000001', enrichment_status: 'complete', embedding_status: 'complete', abstract: 'Synthetic useful abstract.' });
      f.h.rpc = async (name: string, body: any) => {
        assert.equal(name, 'search_radiographics_articles'); assert.equal(body.query_embedding.length, 1536); assert.equal(body.result_limit, 3);
        if ('searchFailure' in item) throw new Error('Synthetic search outage');
        return [{ article_id: '20000000-0000-4000-8000-000000000001', title: 'Synthetic article', authors: [], publication_date: '2025-01-01', doi: null, rsna_url: 'https://pubs.rsna.org/doi/synthetic', summary: 'Synthetic summary', matched_concepts: [], relevance_score: 1, semantic_score: 1, concept_score: 1 }];
      };
      if ('embeddingFailure' in item) f.embedding = async () => { throw new Error('Synthetic embedding outage'); };
    }
    if ('status' in item) f.h.tables.radiopaedia_topic_mappings.push({ id: '10000000-0000-4000-8000-000000000001', canonical_topic: 'Cirrhosis', normalized_topic: 'cirrhosis', radiopaedia_slug: 'cirrhosis', radiopaedia_url: 'https://radiopaedia.org/articles/cirrhosis', status: item.status });
    if (item.name === 'durable') { const { topicKey, title, ...content } = canonical('synthetic_durable_topic'); f.h.tables.knowledge_topics.push({ topic_key: topicKey, title, content }); }
    const model = f.model;
    f.model = async (params, signal) => {
      if ('providerFailure' in item) throw new Error('Private provider details');
      const result = await model(params, signal);
      if ('schemaFailure' in item) result.output_parsed = { topics: [] };
      if ('keyFailure' in item) result.output_parsed.topics[0].topicKey = 'different_topic';
      return result;
    };
    const response = legacy ? await f.h.call('learn', { topicKeys: item.keys }) : await post(f.port, { topicKeys: item.keys });
    const body = legacy ? await (response as Response).json() : (response as any).body;
    await f.h.flush(); await f.backend.application.drain();
    return { status: response.status, body: stableMappings(body), noStore: legacy ? (response as Response).headers.get('cache-control') : (response as any).headers['cache-control'], model: f.h.providerCalls, ledger: f.h.tables.member_api_requests.map(normalized), usage: f.h.tables.member_model_usage.map(normalized) };
  });
  const legacy = await capture(true), node = await capture(false);
  assert.deepEqual(node, legacy);
  if (item.name === 'catalog-results') assert.ok(node.body.suggestedReading.some((row: any) => row.id === '20000000-0000-4000-8000-000000000001' && row.source === 'radiographics' && row.abstractExcerpt === 'Synthetic useful abstract.'));
  if ('status' in item) {
    const mapping = node.body.suggestedReading.find((row: any) => row.source === 'radiopaedia');
    if (item.status === 'rejected') assert.equal(mapping, undefined);
    else { assert.equal(mapping.radiopaediaStatus, item.status); assert.equal(mapping.canManageMapping, item.manager); }
  }
  assert.equal(node.status, /failure/.test(item.name) ? 400 : 200);
  for (const call of node.model) { assert.equal(call.store, false); assert.deepEqual(call.reasoning, { effort: 'low' }); assert.equal(call.text.format.name, 'canonical_radiology_learning_topics'); }
});

for (const body of [{}, { topicKeys: [] }, { topicKeys: ['cirrhosis'], report: 'Forbidden extra field' }, { topicKeys: ['a', 'b', 'c', 'd', 'e'] }, { topicKeys: [1] }, { topicKeys: ['bad123'] }, { topicKeys: ['a'.repeat(121)] }, 'invalid JSON']) test('Strict Learn validation preserves legacy rejection: ' + JSON.stringify(body).slice(0, 70), options, () => fixture(async f => {
  const old = await f.h.route('learn').POST(typeof body === 'string' ? new Request('https://frontend.invalid/api/learn', { method: 'POST', body }) : f.h.request('learn', body));
  const next = await post(f.port, body);
  assert.equal(next.status, 400); assert.equal(old.status, next.status); assert.deepEqual(next.body, await old.json()); assert.equal(f.h.providerCalls.length, 0);
}));

test('Learn has bounded body handling, method contract and no cacheable responses', options, () => fixture(async f => {
  assert.equal((await request(f.port, '/api/learn')).status, 405);
  assert.equal((await post(f.port, ' '.repeat(16385))).status, 413);
  assert.equal((await post(f.port, {}, 'a', ['Content-Encoding: gzip'])).status, 415);
  assert.equal(f.h.providerCalls.length, 0);
}));
for (const scenario of ['missing', 'malformed', 'duplicate', 'invalid', 'inactive', 'unapproved', 'database-failure'] as const) test('Learn authorization fails closed before clinical work: ' + scenario, options, () => fixture(async f => {
  let token = 'a', expected = 401;
  if (scenario === 'missing') token = '';
  if (scenario === 'invalid') f.deps.verifyToken = async () => ({ data: { user: null }, error: new AuthApiError('Synthetic invalid token', 401, 'bad_jwt') });
  if (scenario === 'inactive') { f.h.tables.allowed_users[0].is_active = false; expected = 403; }
  if (scenario === 'unapproved') { f.h.tables.allowed_users = []; expected = 403; }
  if (scenario === 'database-failure') { f.h.failures.add('allowed_users'); expected = 500; }
  const next = scenario === 'malformed' ? await request(f.port, '/api/learn', ['Authorization: Basic aaa'], 'POST') : await post(f.port, undefined, token, scenario === 'duplicate' ? ['Authorization: Bearer b'] : []);
  assert.equal(next.status, expected); assert.equal(f.h.providerCalls.length, 0); assert.equal(f.h.tables.member_api_requests.length, 0); assert.equal(f.h.tables.knowledge_topics.length, 0);
}));

test('Seed and durable cache hits do not invoke a model; durable hit hydrates process memory', options, () => fixture(async f => {
  const { topicKey, title, ...content } = canonical('synthetic_durable_topic'); f.h.tables.knowledge_topics.push({ topic_key: topicKey, title, content });
  for (const key of ['cirrhosis', topicKey, topicKey]) assert.equal((await post(f.port, { topicKeys: [key] })).status, 200);
  assert.equal(f.h.providerCalls.length, 0);
  assert.equal(f.h.calls.filter(c => c.table === 'knowledge_topics').length, 1);
  await f.backend.application.drain(); assert.equal(f.h.tables.member_model_usage.length, 0);
}));
test('Failed durable save retains existing memory-cache fallback', options, () => fixture(async f => {
  f.h.failures.add('knowledge_topics');
  assert.equal((await post(f.port)).status, 200); assert.equal((await post(f.port)).status, 200);
  assert.equal(f.h.providerCalls.length, 1); await f.backend.application.drain(); assert.equal(f.h.tables.member_model_usage.length, 1);
}));
test('Mapping permission is refreshed after generation and remains independent of developer privilege', options, () => fixture(async f => {
  f.h.tables.allowed_users[0].can_manage_second_look_catalog = true; f.h.tables.allowed_users[0].can_manage_radiopaedia = true;
  f.model = async params => { f.h.tables.allowed_users[0].can_manage_radiopaedia = false; return f.h.provider(params); };
  const result = await post(f.port); assert.equal(result.status, 200);
  const mappings = (result.body as any).suggestedReading.filter((row: any) => row.source === 'radiopaedia');
  assert.ok(mappings.length); assert.ok(mappings.every((row: any) => row.canManageMapping === false));
}));

test('Concurrent same-topic requests share one actual model call and creator-only accounting', options, () => fixture(async f => {
  const entered = deferred(), joined = deferred(), gate = deferred(); const model = f.model;
  const fetch = f.h.fetch; let lookups = 0;
  globalThis.fetch = async (input, init) => { const req = new Request(input, init); if (new URL(req.url).pathname.endsWith('/knowledge_topics') && req.method === 'GET' && ++lookups === 3) joined.resolve(); return fetch(req); };
  f.model = async (p, s) => { entered.resolve(); await gate.promise; return model(p, s); };
  const a = post(f.port);
  try {
    await within(entered.promise); const b = post(f.port, undefined, 'b'); await within(joined.promise); gate.resolve();
    const results = await Promise.all([a, b]); assert.ok(results.every(r => r.status === 200)); assert.deepEqual(results[0].body, results[1].body);
    await f.backend.application.drain(); assert.equal(f.h.providerCalls.length, 1); assert.equal(f.h.tables.member_model_usage.length, 1);
    assert.equal(f.h.tables.member_model_usage[0].request_id, ledger(f.h, USER_A).id); assert.equal(ledger(f.h, USER_B).model_calls, 0);
  } finally { gate.resolve(); await a; }
}));

test('Disconnecting creator leaves shared generation available to another user and retains late usage', options, () => fixture(async f => {
  const entered = deferred(), joined = deferred(), gate = deferred(); let sharedSignal!: AbortSignal; const model = f.model;
  const fetch = f.h.fetch; let gets = 0;
  globalThis.fetch = async (input, init) => { const req = new Request(input, init); const response = await fetch(req); if (new URL(req.url).pathname.endsWith('/knowledge_topics') && req.method === 'GET' && ++gets === 3) joined.resolve(); return response; };
  f.model = async (p, s) => { sharedSignal = s!; entered.resolve(); await gate.promise; return model(p, s); };
  const closed = deferred(); f.backend.server.on('request', (req, res) => { if (req.headers.authorization === 'Bearer a') res.once('close', () => closed.resolve()); });
  const a = connection(f.port, 'synthetic_educational_topic'); const observed = a.response.catch(() => null);
  try {
    await within(entered.promise); const b = post(f.port, undefined, 'b'); await within(joined.promise);
    a.socket.destroy(new Error('Synthetic disconnect')); await observed; await within(closed.promise); assert.equal(sharedSignal.aborted, false);
    gate.resolve(); assert.equal((await b).status, 200); await f.backend.application.drain();
    assert.equal(f.h.providerCalls.length, 1); assert.equal(ledger(f.h).failure_category, 'client_disconnect');
    assert.equal(ledger(f.h, USER_B).outcome, 'success'); assert.equal(f.h.tables.member_model_usage.length, 1); assert.equal(f.h.tables.member_model_usage[0].request_id, ledger(f.h).id);
  } finally { gate.resolve(); a.socket.destroy(); await observed; }
}));

test('HTTP deadline returns safe 504 while noncooperative provider remains observed until late usage', options, () => fixture(async f => {
  const entered = deferred(), gate = deferred(); const model = f.model; let signal!: AbortSignal;
  f.model = async (p, s) => { signal = s!; entered.resolve(); await gate.promise; return model(p, s); };
  const pending = post(f.port);
  try {
    await within(entered.promise); const result = await pending; assert.equal(result.status, 504); assert.equal((result.body as any).error.code, 'learn_timeout');
    assert.equal(signal.aborted, false, 'Shared work has its own deadline.'); assert.ok(f.backend.application.pendingWork() > 0); assert.equal(f.h.tables.member_model_usage.length, 0);
    gate.resolve(); await f.backend.application.drain();
    assert.equal(ledger(f.h).failure_category, 'learn_timeout'); assert.equal(f.h.tables.member_model_usage.length, 1); assert.equal(f.h.tables.knowledge_topics.length, 1);
  } finally { gate.resolve(); await pending; }
}, { learnDeadlineMs: 40, learnGenerationDeadlineMs: 1000 }));

test('Independent shared-generation deadline aborts provider, returns sanitized 504 and cleans failed entry for retry', options, () => fixture(async f => {
  const entered = deferred(); f.model = async (_p, s) => aborted(s!, entered);
  const result = await post(f.port); assert.equal(result.status, 504); assert.equal((result.body as any).error.code, 'learn_generation_timeout');
  await within(entered.promise); await f.backend.application.drain(); assert.equal(f.h.tables.knowledge_topics.length, 0);
  f.model = async p => f.h.provider(p); assert.equal((await post(f.port)).status, 200); assert.equal(f.h.providerCalls.length, 2);
}, { learnGenerationDeadlineMs: 40, learnDeadlineMs: 1000 }));

test('Expired noncooperative shared work blocks duplicate invocation and late usage is preserved without cache save', options, () => fixture(async f => {
  const gate = deferred(), entered = deferred(); const model = f.model; let shared!: AbortSignal;
  f.model = async (p, s) => { shared = s!; entered.resolve(); await gate.promise; return model(p, s); };
  try {
    const first = post(f.port); await within(entered.promise); assert.equal((await first).status, 504); assert.equal(shared.aborted, true);
    assert.equal((await post(f.port, undefined, 'b')).status, 504); assert.equal(f.h.providerCalls.length, 1);
    gate.resolve(); await f.backend.application.drain(); assert.equal(f.h.tables.knowledge_topics.length, 0); assert.equal(f.h.tables.member_model_usage.length, 1);
    f.model = async p => f.h.provider(p); assert.equal((await post(f.port)).status, 200); assert.equal(f.h.providerCalls.length, 2);
  } finally { gate.resolve(); }
}, { learnGenerationDeadlineMs: 40, learnDeadlineMs: 1000 }));

test('Cancellation during initial cache lookup cannot turn a repository fallback into a model call', options, () => fixture(async f => {
  const entered = deferred();
  globalThis.fetch = async (input, init) => { const req = new Request(input, init); if (new URL(req.url).pathname.endsWith('/knowledge_topics')) return aborted(req.signal, entered); return f.h.fetch(req); };
  const result = await post(f.port); await within(entered.promise); assert.equal(result.status, 504); await f.backend.application.drain(); assert.equal(f.h.providerCalls.length, 0);
}, { learnDeadlineMs: 40 }));

test('Late usage without provider totals stays unknown; accounting failure remains safely observed', options, () => fixture(async f => {
  f.model = async p => ({ ...(await f.h.provider(p)), usage: null });
  assert.equal((await post(f.port)).status, 200); await f.backend.application.drain();
  const usage = f.h.tables.member_model_usage[0]; for (const key of ['input_tokens', 'output_tokens', 'estimated_cost_usd']) assert.equal(usage[key], null);
  const logged: unknown[] = []; const old = console.error; console.error = (...values) => { logged.push(values); };
  try { f.h.failures.add('member_model_usage'); assert.equal((await post(f.port, { topicKeys: ['synthetic_other_topic'] })).status, 200); await f.backend.application.drain(); assert.equal(logged.length, 1); assert.doesNotMatch(JSON.stringify(logged), /Bearer|synthetic-offline-key/); }
  finally { console.error = old; }
}));

test('Graceful shutdown waits for shared generation and creator accounting', options, () => fixture(async f => {
  const entered = deferred(), gate = deferred(); const model = f.model;
  f.model = async (p, s) => { entered.resolve(); await gate.promise; return model(p, s); };
  const pending = post(f.port);
  try { await within(entered.promise); const stopping = f.backend.shutdown(); gate.resolve(); assert.equal((await pending).status, 200); assert.equal((await stopping).forced, false); assert.equal(f.h.tables.member_model_usage.length, 1); }
  finally { gate.resolve(); await pending; }
}));
test('Forced shutdown is bounded while noncooperative shared work remains tracked for later cleanup', options, () => fixture(async f => {
  const entered = deferred(), gate = deferred(); const model = f.model;
  f.model = async (p, s) => { entered.resolve(); await gate.promise; return model(p, s); };
  const pending = post(f.port).catch(() => null);
  try { await within(entered.promise); assert.equal((await within(f.backend.shutdown())).forced, true); assert.ok(f.backend.application.pendingWork() > 0); gate.resolve(); await pending; await within(f.backend.application.drain()); assert.equal(f.h.tables.member_model_usage.length, 1); }
  finally { gate.resolve(); await pending; }
}, { shutdownGraceMs: 40 }));

for (const field of ['learnDeadlineMs', 'learnGenerationDeadlineMs'] as const) for (const invalid of [0, -1, 180001, Infinity, NaN, 1.5, null, "180000"] as const) test('Invalid bounded Learn configuration rejected: ' + field + '=' + invalid, () => {
  const { createApplication } = requireLocal('./backend/src/app.ts'); assert.throws(() => createApplication({ [field]: invalid }), /Invalid Learn deadline/);
});

test('Learn model changes are restricted to optional cancellation, with complete original source hash preserved', async () => {
  const original = JSON.parse(await readFile('docs/azure-migration/source-fingerprints.json', 'utf8')).files['lib/ai/learn.ts'];
  const source = (await readFile('lib/ai/learn.ts', 'utf8')).replace('topics: LearnTopicDescriptor[], signal?: AbortSignal', 'topics: LearnTopicDescriptor[]').replace('  signal?.throwIfAborted();\n', '').replace('  }, ...(signal ? [{ signal }] : [])), modelTimingMetadata);', '  }), modelTimingMetadata);');
  assert.equal(createHash('sha256').update(source).digest('hex'), original);
});

test('Synthetic Learn phase timings are recorded as local fixture measurements only', options, () => fixture(async f => {
  const samples = [];
  const { topicKey, title, ...content } = canonical('synthetic_durable_timing'); f.h.tables.knowledge_topics.push({ topic_key: topicKey, title, content });
  for (const topicKeys of [['cirrhosis'], ['synthetic_durable_timing'], ['synthetic_educational_topic'], ['synthetic_educational_topic'], ['synthetic_first_topic', 'synthetic_second_topic']]) {
    const start = performance.now(), response = await post(f.port, { topicKeys }); assert.equal(response.status, 200); samples.push({ topicKeys, totalLocalHttpMs: performance.now() - start, timing: response.headers['server-timing'] ?? null });
  }
  await writeFile('/tmp/becquerel-learn-synthetic-timing.json', JSON.stringify({ environment: 'Node 24 cloud loopback; synthetic provider/database; no external latency measured', samples }, null, 2));
}));

test('Both HTTP callers can expire while one independently bounded shared operation remains observed', options, () => fixture(async f => {
  const entered = deferred(), gate = deferred(); const model = f.model; let shared!: AbortSignal;
  f.model = async (p, s) => { shared = s!; entered.resolve(); await gate.promise; return model(p, s); };
  const a = post(f.port);
  try {
    await within(entered.promise); const b = post(f.port, undefined, 'b');
    const results = await Promise.all([a, b]); assert.deepEqual(results.map(r => r.status), [504, 504]);
    assert.equal(f.h.providerCalls.length, 1); assert.equal(shared.aborted, false);
    gate.resolve(); await f.backend.application.drain(); assert.equal(f.h.tables.member_model_usage.length, 1);
    assert.ok(f.h.tables.member_api_requests.every(row => row.failure_category === 'learn_timeout'));
  } finally { gate.resolve(); await a; }
}, { learnDeadlineMs: 60, learnGenerationDeadlineMs: 1000 }));

test('A newly admitted caller can finish shared work after the initiating HTTP deadline', options, () => fixture(async f => {
  const entered = deferred(), gate = deferred(); const model = f.model;
  f.model = async (p, s) => { entered.resolve(); await gate.promise; return model(p, s); };
  const a = post(f.port);
  try {
    await within(entered.promise); assert.equal((await a).status, 504);
    const joined = deferred(); const fetch = f.h.fetch;
    globalThis.fetch = async (input, init) => { const req = new Request(input, init); const result = await fetch(req); if (new URL(req.url).pathname.endsWith('/knowledge_topics') && req.method === 'GET') joined.resolve(); return result; };
    const b = post(f.port, undefined, 'b'); await within(joined.promise); gate.resolve(); assert.equal((await b).status, 200);
    await f.backend.application.drain(); assert.equal(f.h.providerCalls.length, 1); assert.equal(ledger(f.h, USER_B).outcome, 'success');
  } finally { gate.resolve(); await a; }
}, { learnDeadlineMs: 100, learnGenerationDeadlineMs: 1000 }));

test('Disconnect during body parsing cleans request resources without starting cache or model work', options, () => fixture(async f => {
  const accepted = deferred(); f.backend.server.once('request', () => accepted.resolve());
  const conn = openHttp(f.port, 'POST /api/learn HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer a\r\nContent-Length: 200\r\n\r\n{"topicKeys":');
  const observed = conn.response.catch(() => null); await within(accepted.promise); conn.socket.destroy(new Error('Synthetic disconnect')); await observed;
  await within(f.backend.application.drain()); assert.equal(f.h.providerCalls.length, 0); assert.equal(f.h.calls.filter(c => c.table === 'knowledge_topics').length, 0);
}));

test('A mapping mutation accepted before cancellation remains observed; no refresh starts afterward', options, () => fixture(async f => {
  const accepted = deferred(), gate = deferred();
  globalThis.fetch = async (input, init) => {
    const req = new Request(input, init); const response = await f.h.fetch(req);
    if (new URL(req.url).pathname.endsWith('/radiopaedia_topic_mappings') && req.method === 'POST') { accepted.resolve(); await gate.promise; }
    return response;
  };
  const pending = post(f.port, { topicKeys: ['cirrhosis'] });
  try {
    await within(accepted.promise); assert.equal((await pending).status, 504); assert.equal(f.h.tables.radiopaedia_topic_mappings.length, 1); assert.ok(f.backend.application.pendingWork() > 0);
    gate.resolve(); await f.backend.application.drain();
    assert.equal(f.h.calls.filter(c => c.table === 'radiopaedia_topic_mappings' && c.method === 'GET').length, 1); assert.equal(f.h.providerCalls.length, 0);
  } finally { gate.resolve(); await pending; }
}, { learnDeadlineMs: 60 }));

test('Suggested-reading parallel siblings are drained after cancellation without starting search RPCs', options, () => fixture(async f => {
  f.h.tables.radiographics_articles.push({ id: 'article', enrichment_status: 'complete', embedding_status: 'complete' });
  const entered = deferred(), gate = deferred(); let embeddings = 0, signals: AbortSignal[] = [];
  f.embedding = async (p, signal) => { signals.push(signal!); if (++embeddings === 2) entered.resolve(); await gate.promise; return { model: p.model, data: [{ embedding: Array(1536).fill(0) }], usage: { prompt_tokens: 1, total_tokens: 1 } }; };
  const pending = post(f.port, { topicKeys: ['cirrhosis', 'pneumothorax'] });
  try {
    await within(entered.promise); assert.equal((await pending).status, 504); assert.ok(signals.every(s => s.aborted)); assert.ok(f.backend.application.pendingWork() > 0);
    gate.resolve(); await f.backend.application.drain(); assert.equal(f.h.calls.filter(c => c.table === 'rpc/search_radiographics_articles').length, 0);
    assert.equal(f.h.tables.member_model_usage.length, 0, 'Existing embedding accounting is unchanged.');
  } finally { gate.resolve(); await pending; }
}, { learnDeadlineMs: 60 }));

test('Shutdown with pending accounting remains bounded and observes eventual completion', options, () => fixture(async f => {
  const accepted = deferred(), gate = deferred();
  globalThis.fetch = async (input, init) => { const req = new Request(input, init); if (new URL(req.url).pathname.endsWith('/member_api_requests') && req.method === 'PATCH') { accepted.resolve(); await gate.promise; } return f.h.fetch(req); };
  try {
    assert.equal((await post(f.port)).status, 200); await within(accepted.promise); assert.equal((await f.backend.shutdown()).forced, true); assert.ok(f.backend.application.pendingWork() > 0);
    gate.resolve(); await f.backend.application.drain(); assert.equal(f.h.tables.member_model_usage.length, 1);
  } finally { gate.resolve(); }
}, { shutdownGraceMs: 40 }));

test('Compiled independent Learn HTTP: cache/generation, bearer denial, sharing/disconnect, deadlines, late usage and shutdown', { timeout: 30000 }, async () => {
  const { spawn, spawnSync } = await import('node:child_process');
  const { mkdtemp, cp, rm } = await import('node:fs/promises');
  const { resolve, join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const build = spawnSync(process.execPath, ['backend/build.mjs'], { encoding: 'utf8', timeout: 15000 }); assert.equal(build.status, 0, build.stderr);
  const meta = JSON.parse(await readFile('backend/dist/build-meta.json', 'utf8'));
  assert.ok(Object.keys(meta.inputs).some(path => path.endsWith('lib/learn/service.ts')));
  assert.ok(!Object.keys(meta.inputs).some(path => /node_modules\/(next|react|react-dom)\//.test(path)));
  const directory = await mkdtemp(join(tmpdir(), 'becquerel-compiled-learn-')); await cp('backend/dist', directory, { recursive: true });
  try {
    for (const mode of ['normal', 'http-timeout', 'generation-timeout']) {
      const child = spawn(process.execPath, ['--conditions=react-server', '--import', resolve('tests/migration/helpers/offline-preload.mjs'), resolve('tests/migration/backend/compiled-learn-fixture.cjs'), join(directory, 'backend.cjs'), mode], { cwd: directory, env: { PATH: process.env.PATH, NODE_ENV: 'production' }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
      const events: any[] = [], listeners = new Set<() => void>(); let stderr = '', stdout = '';
      child.stderr!.on('data', chunk => { stderr += chunk; }); child.stdout!.on('data', chunk => { stdout += chunk; });
      child.on('message', message => { events.push(message); for (const listener of [...listeners]) listener(); });
      const exited = new Promise<number | null>(resolveExit => child.once('exit', code => resolveExit(code)));
      const event = (name: string, since = 0, id?: number) => within(new Promise<any>(resolveEvent => {
        const check = () => { const found = events.slice(since).find(item => item.event === name && (id === undefined || item.id === id)); if (found) { listeners.delete(check); resolveEvent(found); } }; listeners.add(check); check();
      }));
      let commandId = 0;
      const command = (command: string, extra: Record<string, unknown> = {}) => { const id = ++commandId; child.send({ command, id, ...extra }); return event('reply', 0, id); };
      let revoke = () => {};
      try {
        const { port } = await event('ready'); revoke = (await import('./backend/loopback-preload.mjs' as string)).allowBackendPort(port);
        assert.equal((await request(port)).status, 200); assert.equal((await request(port, '/auth/me', ['Authorization: Bearer a'])).status, 200);
        const origin = 'https://compiled-frontend.example.invalid';
        const preflight = await request(port, '/api/learn', ['Origin: ' + origin, 'Access-Control-Request-Method: POST', 'Access-Control-Request-Headers: authorization,content-type'], 'OPTIONS');
        assert.equal(preflight.status, 204); assert.equal(preflight.headers['access-control-allow-origin'], origin); assert.equal(preflight.headers['access-control-allow-credentials'], undefined);
        const beforeLearn = await command('snapshot'); assert.equal(beforeLearn.modelCalls, 0); assert.equal(beforeLearn.ledger.length, 0);
        const denied = await post(port, { topicKeys: ['cirrhosis'] }, 'a', ['Origin: https://unapproved.example.invalid']); assert.equal(denied.status, 403); assert.equal(denied.headers['access-control-allow-origin'], undefined);
        const corsSuccess = await post(port, { topicKeys: ['cirrhosis'] }, 'a', ['Origin: ' + origin]); assert.equal(corsSuccess.status, 200); assert.equal(corsSuccess.headers['access-control-allow-origin'], origin);
        const corsDenied = await post(port, { topicKeys: ['cirrhosis'] }, '', ['Origin: ' + origin]); assert.equal(corsDenied.status, 401); assert.equal(corsDenied.headers['access-control-allow-origin'], origin);
        assert.equal((await request(port, '/health', ['Origin: ' + origin])).headers['access-control-allow-origin'], undefined);

        assert.equal((await post(port, { topicKeys: ['cirrhosis'] }, '')).status, 401);
        if (mode === 'normal') {
          assert.equal((await post(port, { topicKeys: ['cirrhosis'] })).status, 200); assert.equal((await post(port, { topicKeys: ['compiled_topic'] })).status, 200);
          const a = connection(port, 'held_shared_topic'); const observed = a.response.catch(() => null); await event('model_pending');
          const b = post(port, { topicKeys: ['held_shared_topic'] }, 'b');
          // A second auth response provides a concrete HTTP barrier while provider work stays gated.
          assert.equal((await request(port, '/auth/me', ['Authorization: Bearer b'])).status, 200);
          const since = events.length; a.socket.destroy(new Error('Synthetic disconnect')); await observed; await event('caller_closed', since);
          await command('release', { topicKey: 'held_shared_topic' }); assert.equal((await b).status, 200);
          const snapshot = await command('drain'); assert.equal(snapshot.modelCalls, 2); assert.equal(snapshot.usage.length, 2); assert.equal(snapshot.unexpectedRequests, 0);
          const failed = snapshot.ledger.find((row: any) => row.failure_category === 'client_disconnect'); assert.ok(failed); assert.ok(snapshot.usage.some((row: any) => row.request_id === failed.id));
          await command('deactivate'); assert.equal((await post(port, { topicKeys: ['cirrhosis'] })).status, 403);
        } else {
          const pending = post(port, { topicKeys: ['held_deadline_topic'] }); await event('model_pending');
          const response = await pending; assert.equal(response.status, 504); assert.equal((response.body as any).error.code, mode === 'http-timeout' ? 'learn_timeout' : 'learn_generation_timeout');
          const snapshot = await command('snapshot'); assert.ok(snapshot.pendingWork > 0); assert.equal(snapshot.usage.length, 0); assert.equal(snapshot.modelCalls, 1);
          await command('release', { topicKey: 'held_deadline_topic' }); const drained = await command('drain'); assert.equal(drained.pendingWork, 0); assert.equal(drained.usage.length, 1); assert.equal(drained.topics, mode === 'http-timeout' ? 1 : 0); assert.equal(drained.unexpectedRequests, 0);
        }
        child.send({ command: 'shutdown' }); assert.equal((await event('stopped')).forced, false); assert.equal(await within(exited), 0, stderr); assert.equal(stderr, ''); assert.doesNotMatch(stdout, /synthetic-service-key|Bearer|example.invalid/);
      } finally { revoke(); if (child.exitCode === null) { child.kill('SIGKILL'); await exited; } }
    }
  } finally { await rm(directory, { recursive: true, force: true }); }
});
