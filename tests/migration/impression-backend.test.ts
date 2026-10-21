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
import { RouteHarness, deferred, REPORT, USER_A, USER_B, requireLocal } from './helpers/route-harness';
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
  delete requireLocal.cache[requireLocal.resolve('./app/api/impression/route.ts')];
  h.tables.model_pricing[0].model = 'gpt-6.1-sol';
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
  return request(port, '/api/impression', [...(token ? ['Authorization: Bearer ' + token] : []), 'Content-Type: application/json', 'Content-Length: ' + Buffer.byteLength(text), ...extra], 'POST', text);
}
function ledger(h: RouteHarness) { return h.tables.member_api_requests.at(-1)!; }
function normalize(row: Record<string, any>) {
  const { id, request_id, started_at, finished_at, duration_ms, provider_response_id, ...rest } = row; return rest;
}
const cases = [
  { id: 'normal-ct', report: 'SYNTHETIC CT abdomen and pelvis. FINDINGS: No acute abnormality.', expectAlert: false },
  { id: 'several-findings', report: REPORT, expectAlert: false },
  ...RECONCILIATION_FIXTURES,
  { id: 'schema-maxima', report: REPORT, expectAlert: true },
];
for (const item of cases) test('Legacy/listening Node complete-JSON and model/accounting parity: ' + item.id, options, () => fixture(async f => {
  const output = { impression: item.id === 'schema-maxima' ? Array.from({ length: 8 }, (_, i) => 'Synthetic item ' + i) : ['Synthetic deterministic finding.'], reconciliationAlerts: item.expectAlert ? Array.from({ length: item.id === 'schema-maxima' ? 2 : 1 }, () => ({ category: 'material_internal_contradiction', message: 'Synthetic fixture contradiction.' })) : [] };
  const provider = f.h.provider;
  f.model = async params => ({ ...(await provider(params)), output_parsed: output });
  const old = await f.h.call('impression', { report: item.report }); await f.h.flush();
  const oldJson = await old.json(), oldCall = f.h.providerCalls.at(-1);
  const oldLedger = normalize(ledger(f.h)), oldUsage = normalize(f.h.tables.member_model_usage.at(-1)!);
  const started = performance.now();
  const next = await post(f.port, { report: item.report });
  assert.ok(performance.now() >= started);
  await within(f.backend.application.drain());
  assert.equal(next.status, old.status); assert.deepEqual(next.body, oldJson); assert.deepEqual(next.body, output);
  assert.equal(next.headers['cache-control'], old.headers.get('cache-control'));
  assert.match(next.headers['content-type'], /^application\/json/);
  assert.match(next.headers['x-becquerel-trace-id'], /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.deepEqual(f.h.providerCalls.at(-1), oldCall);
  assert.equal(oldCall.store, false); assert.equal(oldCall.stream, undefined);
  assert.deepEqual(normalize(ledger(f.h)), oldLedger);
  assert.deepEqual(normalize(f.h.tables.member_model_usage.at(-1)!), oldUsage);
  assert.equal(f.h.tables.member_api_requests.length, 2); assert.equal(f.h.tables.member_model_usage.length, 2);
  assert.equal(f.h.tables.member_model_usage.at(-1)!.estimated_cost_usd, 0.00039);
  assert.doesNotMatch(JSON.stringify([f.h.tables.member_api_requests, f.h.tables.member_model_usage, f.events]), /SYNTHETIC|renal lesion|REPORT:|Bearer|synthetic-offline-key/);
}));

test('Strict payload failures preserve generic legacy 400 and cannot invoke the provider', options, () => fixture(async f => {
  for (const body of ['{', 'null', '[]', '{}', JSON.stringify({ report: '' }), JSON.stringify({ report: 'short' }), JSON.stringify({ report: REPORT, userId: USER_B }), JSON.stringify({ report: 'x'.repeat(100001) })]) {
    const result = await post(f.port, body); assert.equal(result.status, 400);
    assert.deepEqual(result.body, { error: 'Impression generation failed. The report was not stored.' });
  }
  await f.backend.application.drain(); assert.equal(f.h.providerCalls.length, 0);
  assert.ok(f.h.tables.member_api_requests.every(row => row.outcome === 'failed' && row.model_calls === 0));
}));
test('Inclusive character limits, escaped Unicode and exact transport-byte boundary remain accepted', options, () => fixture(async f => {
  for (const report of ['x'.repeat(20), 'x'.repeat(100000), '\u0001'.repeat(100000), 'é'.repeat(100000)]) assert.equal((await post(f.port, { report })).status, 200);
  const minimal = JSON.stringify({ report: REPORT });
  const padded = minimal + ' '.repeat(IMPRESSION_BODY_LIMIT - Buffer.byteLength(minimal));
  assert.equal((await post(f.port, padded)).status, 200);
  const escaped = '{"report":"' + '\\u0001'.repeat(100000) + '"}';
  assert.equal((await post(f.port, escaped)).status, 200);
  assert.equal((await request(f.port, '/api/impression', ['Authorization: Bearer a', 'Content-Length: ' + (IMPRESSION_BODY_LIMIT + 1)], 'POST')).status, 413);
}));
test('Chunked streaming body limit is enforced without relying on Content-Length', options, () => fixture(async f => {
  const text = ' '.repeat(IMPRESSION_BODY_LIMIT + 1);
  const result = await request(f.port, '/api/impression', ['Authorization: Bearer a', 'Transfer-Encoding: chunked'], 'POST', text.length.toString(16) + '\r\n' + text + '\r\n0\r\n\r\n');
  assert.equal(result.status, 413); assert.equal(f.h.providerCalls.length, 0);
}));
test('Content-Type compatibility, compressed-body rejection, exact methods and unknown routes', options, () => fixture(async f => {
  const text = JSON.stringify({ report: REPORT });
  for (const contentType of ['', 'Content-Type: text/plain', 'Content-Type: application/octet-stream']) {
    const result = await request(f.port, '/api/impression', ['Authorization: Bearer a', 'Content-Length: ' + Buffer.byteLength(text), ...(contentType ? [contentType] : [])], 'POST', text);
    assert.equal(result.status, 200);
  }
  const bom = '\uFEFF' + text;
  const legacy = await f.h.route('impression').POST(new Request('https://frontend.invalid/api/impression', { method: 'POST', body: bom }));
  const standalone = await post(f.port, bom, 'a', ['Content-Encoding: IDENTITY']);
  assert.equal(standalone.status, legacy.status); assert.deepEqual(standalone.body, await legacy.json());
  await f.h.flush();
  assert.equal((await post(f.port, { report: REPORT }, 'a', ['Content-Encoding: gzip'])).status, 415);
  for (const method of ['GET', 'PUT']) { const result = await request(f.port, '/api/impression', [], method); assert.equal(result.status, 405); assert.equal(result.headers.allow, 'POST'); }
  assert.equal((await request(f.port, '/api/impression', [], 'OPTIONS')).status, 403, 'Primary preflight without an approved origin fails closed.');
  assert.equal((await request(f.port, '/api/review')).status, 405);
  assert.equal((await request(f.port, '/api/learn')).status, 405);
  assert.equal((await request(f.port, '/api/becqi')).status, 405);
  for (const path of ['/api/unknown', '/api/impression/']) assert.equal((await request(f.port, path)).status, 404);
}));
test('Malformed, duplicate, expired and unapproved credentials fail before clinical work', options, () => fixture(async f => {
  for (const headers of [[], ['Authorization: Basic a'], ['Authorization: Bearer a, Bearer b'], ['Authorization: Bearer a', 'authorization: Bearer b'], ['Authorization: Bearer a', 'Authorization: Basic b']]) {
    assert.equal((await request(f.port, '/api/impression', headers, 'POST')).status, 401);
  }
  f.deps.verifyToken = async () => ({ data: { user: null }, error: new AuthApiError('Synthetic expired or invalid token', 401, 'bad_jwt') });
  assert.equal((await post(f.port, { report: REPORT })).status, 401);
  f.deps.verifyToken = async () => ({ data: { user: { id: USER_A, email: 'unapproved@example.invalid' } as User }, error: null });
  assert.equal((await post(f.port, { report: REPORT })).status, 403);
  f.deps.verifyToken = async () => ({ data: { user: { id: USER_A, email: 'member0@example.invalid' } as User }, error: null });
  f.h.tables.allowed_users[0].is_active = false;
  assert.equal((await post(f.port, { report: REPORT })).status, 403);
  f.h.tables.allowed_users[0].is_active = true; f.h.failures.add('allowed_users');
  assert.equal((await post(f.port, { report: REPORT })).status, 500);
  assert.equal(f.h.providerCalls.length, 0); assert.equal(f.h.tables.member_api_requests.length, 0);
}));
test('Provider failures, timeout and structured-output errors retain legacy HTTP/accounting failure contract', options, () => fixture(async f => {
  for (const name of ['Error', 'APIConnectionTimeoutError', 'SchemaFailure']) {
    f.model = async params => { if (name === 'SchemaFailure') return { ...(await f.h.provider(params)), output_parsed: { impression: Array(9).fill('Invalid'), reconciliationAlerts: [] } }; const error = new Error('SYNTHETIC_PRIVATE_PROVIDER_BODY'); error.name = name; throw error; };
    const old = await f.h.call('impression', { report: REPORT }); await f.h.flush();
    const oldBody = await old.json(), oldLedger = normalize(ledger(f.h));
    const response = await post(f.port, { report: REPORT }); assert.equal(response.status, old.status);
    assert.deepEqual(response.body, oldBody); await f.backend.application.drain();
    assert.deepEqual(normalize(ledger(f.h)), oldLedger);
    assert.deepEqual(response.body, { error: 'Impression generation failed. The report was not stored.' });
  }
  await f.backend.application.drain();
  assert.ok(f.h.tables.member_api_requests.every(row => row.outcome === 'failed' && row.model_calls === 1));
  assert.equal(f.h.tables.member_model_usage.length, 2, 'Only the two schema-failed pathway responses supplied usage.');
  assert.ok(f.events.some((event: any) => event.code === 'provider_timeout'));
  assert.doesNotMatch(JSON.stringify(f.events), /PRIVATE_PROVIDER/);
}));
test('Accounting remains fail-open without leaking provider errors or duplicating usage', options, () => fixture(async f => {
  const saved = console.error, messages: unknown[][] = []; console.error = (...args) => { messages.push(args); };
  try {
    f.h.failures.add('member_model_usage');
    assert.equal((await post(f.port, { report: REPORT })).status, 200); await f.backend.application.drain();
    assert.equal(messages.length, 1); assert.deepEqual(messages[0], ['Member analytics persistence failed; usage may be incomplete.']);
    assert.equal(f.h.tables.member_api_requests.length, 1); assert.equal(f.h.tables.member_model_usage.length, 0);
  } finally { console.error = saved; }
}));
test('Deferred accounting runs after response and shutdown waits for its real completion', options, () => fixture(async f => {
  const entered = deferred(), release = deferred(); let finalWrites = 0;
  globalThis.fetch = async (input, init) => {
    const req = new Request(input, init);
    if (new URL(req.url).pathname.endsWith('/member_api_requests') && req.method === 'PATCH') { finalWrites++; entered.resolve(); await release.promise; }
    return f.h.fetch(req);
  };
  try {
    const response = await post(f.port, { report: REPORT }); assert.equal(response.status, 200); await within(entered.promise);
    assert.ok(f.backend.application.pendingWork() > 0);
    let stopped = false; const shutdown = f.backend.shutdown().then(value => { stopped = true; return value; });
    assert.equal(stopped, false); release.resolve(); assert.equal((await within(shutdown)).forced, false);
    assert.equal(finalWrites, 1); assert.equal(f.h.tables.member_model_usage.length, 1);
  } finally { release.resolve(); }
}));
test('Disconnect before body completion stops parsing without starting inference', options, () => fixture(async f => {
  const entered = deferred(); const authorize = f.deps.authorizeUser;
  f.deps.authorizeUser = async (user, signal) => { const value = await authorize(user, signal); entered.resolve(); return value; };
  const connection = openHttp(f.port, 'POST /api/impression HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer a\r\nContent-Length: 1000\r\n\r\n{"report":');
  const observed = connection.response.catch(() => {});
  await within(entered.promise); connection.socket.destroy(new Error('Synthetic disconnect'));  await observed; await within(f.backend.application.drain());
  assert.equal(f.h.providerCalls.length, 0); assert.ok(f.h.tables.member_api_requests.every(row => row.outcome !== 'success'));
}));
test('Disconnect after body validation prevents provider invocation at the service checkpoint', options, () => fixture(async f => {
  // The parser resumes the stream only after policy. Disconnect the socket in the
  // synchronous parse result hook, before the route's next cancellation checkpoint.
  const jsonParse = JSON.parse; const entered = deferred();
  let incoming: IncomingMessage | undefined;
  f.backend.server.prependOnceListener('request', value => { incoming = value; });
  JSON.parse = ((text: string, ...args: any[]) => {
    const parsed = jsonParse(text, ...args);
    if (typeof text === 'string' && text === JSON.stringify({ report: REPORT })) { entered.resolve(); incoming!.emit('aborted'); incoming!.socket.destroy(); }
    return parsed;
  }) as typeof JSON.parse;
  try {
    const text = JSON.stringify({ report: REPORT });
    const conn = openHttp(f.port, `POST /api/impression HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer a\r\nContent-Length: ${Buffer.byteLength(text)}\r\n\r\n${text}`);
    const observed = conn.response.catch(() => {}); await within(entered.promise); await observed; await within(f.backend.application.drain());
    assert.equal(f.h.providerCalls.length, 0);
  } finally { JSON.parse = jsonParse; }
}));
test('Disconnect during abortable inference reaches SDK options and records failure without invented usage', options, () => fixture(async f => {
  const entered = deferred(); let signal: AbortSignal | undefined;
  f.model = async (_params, value) => { signal = value; return cancelled(value!, entered); };
  const text = JSON.stringify({ report: REPORT });
  const conn = openHttp(f.port, `POST /api/impression HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer a\r\nContent-Length: ${Buffer.byteLength(text)}\r\n\r\n${text}`);
  const observed = conn.response.catch(() => {}); await within(entered.promise); conn.socket.destroy(new Error('Synthetic disconnect'));  await observed; await within(f.backend.application.drain());
  assert.equal(signal!.aborted, true); assert.equal(ledger(f.h).outcome, 'failed'); assert.equal(ledger(f.h).failure_category, 'client_disconnect'); assert.equal(f.h.tables.member_model_usage.length, 0);
}));
test('Noncooperative provider finishing after disconnect retains actual usage and tracked cleanup', options, () => fixture(async f => {
  const entered = deferred(), release = deferred(), disconnected = deferred(); f.model = async (params, signal) => { signal!.addEventListener('abort', () => disconnected.resolve(), { once: true }); entered.resolve(); await release.promise; return f.h.provider(params); };
  const text = JSON.stringify({ report: REPORT });
  const conn = openHttp(f.port, `POST /api/impression HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer a\r\nContent-Length: ${Buffer.byteLength(text)}\r\n\r\n${text}`);
  const observed = conn.response.catch(() => {});
  try {
    await within(entered.promise); conn.socket.destroy(new Error('Synthetic disconnect'));  await observed;
    await within(disconnected.promise); assert.ok(f.backend.application.pendingWork() > 0); release.resolve(); await within(f.backend.application.drain());
    assert.equal(ledger(f.h).outcome, 'failed'); assert.equal(ledger(f.h).failure_category, 'client_disconnect');
    assert.equal(f.h.tables.member_model_usage.length, 1); assert.equal(f.h.tables.member_model_usage[0].input_tokens, 100);
  } finally { release.resolve(); }
}));
test('Impression deadline aborts pending inference and retains failed accounting', options, () => fixture(async f => {
  const entered = deferred(); f.model = async (_params, signal) => cancelled(signal!, entered);
  const response = await post(f.port, { report: REPORT }); assert.equal(response.status, 504);
  await within(entered.promise); await within(f.backend.application.drain());
  assert.equal(ledger(f.h).failure_category, 'impression_timeout'); assert.equal(ledger(f.h).http_status, 504);
}, { impressionDeadlineMs: 30 }));
test('Impression authentication timeout cannot parse or invoke clinical providers', options, () => fixture(async f => {
  const entered = deferred(); f.deps.verifyToken = async (_token, signal) => cancelled(signal!, entered);
  const response = await post(f.port, { report: REPORT }); assert.equal(response.status, 503);
  assert.equal((response.body as any).error.code, 'authentication_timeout'); assert.equal(f.h.providerCalls.length, 0);
}, { authenticationDeadlineMs: 30 }));
for (const reverse of [false, true]) test('Concurrent impressions preserve verified identity, usage and completion order ' + reverse, options, () => fixture(async f => {
  const entered = [deferred(), deferred()], gates = [deferred(), deferred()];
  f.model = async params => { const index = params.input[1].content.includes('USER_B_SYNTHETIC') ? 1 : 0; entered[index].resolve(); await gates[index].promise; return { ...(await f.h.provider(params)), usage: { input_tokens: index ? 200 : 100, output_tokens: index ? 40 : 20, input_tokens_details: { cached_tokens: 10 } } }; };
  const pending = [post(f.port, { report: REPORT }, 'a'), post(f.port, { report: REPORT + ' USER_B_SYNTHETIC' }, 'b')];
  try {
    await within(Promise.all(entered.map(g => g.promise))); const first = reverse ? 1 : 0; gates[first].resolve(); assert.equal((await pending[first]).status, 200); gates[1 - first].resolve(); assert.equal((await pending[1 - first]).status, 200); await f.backend.application.drain();
    for (const [i, id] of [USER_A, USER_B].entries()) {
      const row = f.h.tables.member_api_requests.find(row => row.user_id === id)!; assert.equal(row.outcome, 'success');
      const usage = f.h.tables.member_model_usage.filter(row2 => row2.request_id === row.id); assert.equal(usage.length, 1); assert.equal(usage[0].input_tokens, i ? 200 : 100);
    }
  } finally { gates.forEach(g => g.resolve()); await Promise.allSettled(pending); }
}));
test('Graceful shutdown drains in-flight inference then accounting without cancelling success', options, () => fixture(async f => {
  const entered = deferred(), release = deferred(); let signal: AbortSignal | undefined;
  f.model = async (params, value) => { signal = value; entered.resolve(); await release.promise; return f.h.provider(params); };
  const pending = post(f.port, { report: REPORT });
  try { await within(entered.promise); const shutdown = f.backend.shutdown(); release.resolve(); assert.equal((await pending).status, 200); assert.equal((await shutdown).forced, false); assert.equal(signal!.aborted, false); assert.equal(f.h.tables.member_model_usage.length, 1); }
  finally { release.resolve(); await pending; }
}));
test('Forced shutdown cancels inference, observes rejection and drains accounting cleanup', options, () => fixture(async f => {
  const entered = deferred(); f.model = async (_params, signal) => cancelled(signal!, entered);
  const pending = post(f.port, { report: REPORT }).catch(() => null);
  await within(entered.promise); assert.equal((await within(f.backend.shutdown())).forced, true); await pending; await within(f.backend.application.drain());
  assert.equal(ledger(f.h).outcome, 'failed'); assert.equal(ledger(f.h).failure_category, 'server_shutdown');
  // Repeated shutdown legitimately preserves forced=true; the fixture handles this case.
}, { shutdownGraceMs: 30 }));

test('Concurrent cancellation cannot affect another user or cross accounting identities', options, () => fixture(async f => {
  const entered = deferred();
  f.model = async (params, signal) => params.input[1].content.includes('CANCEL_ME') ? cancelled(signal!, entered) : f.h.provider(params);
  const text = JSON.stringify({ report: REPORT + ' CANCEL_ME' });
  const conn = openHttp(f.port, `POST /api/impression HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer a\r\nContent-Length: ${Buffer.byteLength(text)}\r\n\r\n${text}`);
  const failed = conn.response.catch(() => {});
  await within(entered.promise);
  assert.equal((await post(f.port, { report: REPORT }, 'b')).status, 200);
  conn.socket.destroy(new Error('Synthetic disconnect')); await failed; await within(f.backend.application.drain());
  const a = f.h.tables.member_api_requests.find(row => row.user_id === USER_A)!;
  const b = f.h.tables.member_api_requests.find(row => row.user_id === USER_B)!;
  assert.equal(a.outcome, 'failed'); assert.equal(b.outcome, 'success');
  assert.deepEqual(f.h.tables.member_model_usage.map(row => row.request_id), [b.id]);
}));
test('Missing usage stays null and mock mode retains its original no-provider accounting semantics', options, () => fixture(async f => {
  f.model = async params => ({ ...(await f.h.provider(params)), usage: null });
  assert.equal((await post(f.port, { report: REPORT })).status, 200); await f.backend.application.drain();
  const usage = f.h.tables.member_model_usage[0];
  for (const field of ['input_tokens', 'cached_input_tokens', 'output_tokens', 'reasoning_tokens', 'estimated_cost_usd']) assert.equal(usage[field], null);
  process.env.MOCK_AI = 'true';
  assert.equal((await post(f.port, { report: REPORT })).status, 200); await f.backend.application.drain();
  assert.equal(f.h.providerCalls.length, 1); assert.equal(ledger(f.h).is_mock, true); assert.equal(ledger(f.h).model_calls, 0);
}));
test('Scheduler observes callback failure after response and prohibits duplicate scheduling', options, async () => {
  const response = new EventEmitter() as ServerResponse;
  const tracked: Promise<unknown>[] = [], events: unknown[] = []; let ran = false;
  const schedule = afterResponseScheduler(response, promise => { tracked.push(promise); return promise; }, event => events.push(event));
  schedule(async () => { ran = true; throw new Error('Private callback detail'); });
  assert.equal(ran, false); assert.equal(tracked.length, 1);
  assert.throws(() => schedule(async () => {}), /Only one/);
  response.emit('finish'); await Promise.all(tracked);
  assert.equal(ran, true); assert.deepEqual(events, [{ event: 'request_failed', code: 'accounting_failed' }]);
  assert.equal(response.listenerCount('finish') + response.listenerCount('close'), 0);
});
test('Forced shutdown retains nonabortable accounting until its controlled completion', options, () => fixture(async f => {
  const entered = deferred(), release = deferred();
  globalThis.fetch = async (input, init) => {
    const req = new Request(input, init);
    if (new URL(req.url).pathname.endsWith('/member_api_requests') && req.method === 'PATCH') { entered.resolve(); await release.promise; }
    return f.h.fetch(req);
  };
  try {
    assert.equal((await post(f.port, { report: REPORT })).status, 200); await within(entered.promise);
    assert.equal((await f.backend.shutdown()).forced, true); assert.ok(f.backend.application.pendingWork() > 0);
    release.resolve(); await within(f.backend.application.drain()); assert.equal(f.h.tables.member_model_usage.length, 1);
  } finally { release.resolve(); }
}, { shutdownGraceMs: 30 }));
test('Accounting backlog bounds admission before auth/model work instead of dropping ledger tasks', options, () => fixture(async f => {
  const release = deferred(); let finalWrites = 0;
  globalThis.fetch = async (input, init) => {
    const req = new Request(input, init);
    if (new URL(req.url).pathname.endsWith('/member_api_requests') && req.method === 'PATCH') { finalWrites++; await release.promise; }
    return f.h.fetch(req);
  };
  try {
    let admitted = 0;
    for (; admitted <= 128; admitted++) {
      const result = await post(f.port, { report: REPORT });
      if (result.status === 503) { assert.equal((result.body as any).error.code, 'backend_busy'); break; }
      assert.equal(result.status, 200);
    }
    assert.ok(admitted > 0 && admitted <= 128); assert.equal(f.h.providerCalls.length, admitted);
    release.resolve(); await within(f.backend.application.drain());
    assert.equal(finalWrites, admitted); assert.equal(f.h.tables.member_model_usage.length, admitted);
  } finally { release.resolve(); }
}));
test('Clinical service/model source differs only by optional transport cancellation', options, async () => {
  const original = JSON.parse(await readFile('docs/azure-migration/source-fingerprints.json', 'utf8')).files;
  for (const path of ['lib/impression/service.ts', 'lib/ai/impression.ts']) {
    let text = await readFile(path, 'utf8');
    text = text.replace('config?: ImpressionRunConfig, signal?: AbortSignal)', 'config?: ImpressionRunConfig)')
      .replace('  signal?.throwIfAborted();\n', '')
      .replace('runImpressionModel(report, onTelemetry, config, signal)', 'runImpressionModel(report, onTelemetry, config)')
      .replace('  }, ...(signal ? [{ signal }] : [])), metadata);', '  }), metadata);');
    assert.equal(createHash('sha256').update(text).digest('hex'), original[path], path);
  }
});
test('Synthetic local HTTP timing records operational durations only', options, () => fixture(async f => {
  const samples: Record<string, number>[] = [];
  const verify = f.deps.verifyToken; let authMs = 0, providerMs = 0;
  f.deps.verifyToken = async (...args) => { const start = performance.now(); try { return await verify(...args); } finally { authMs += performance.now() - start; } };
  f.model = async params => { const start = performance.now(); try { return await f.h.provider(params); } finally { providerMs += performance.now() - start; } };
  for (let i = 0; i < 10; i++) {
    const start = performance.now(); const result = await post(f.port, { report: REPORT }); const total = performance.now() - start;
    assert.equal(result.status, 200);
    const stages = Object.fromEntries([...result.headers['server-timing'].matchAll(/([a-z0-9_]+);dur=([0-9.]+)/g)].map(([, name, value]) => [name, Number(value)]));
    samples.push({ totalLocalHttpMs: total, verifierDoubleMs: authMs, providerDoubleMs: providerMs, ...stages }); authMs = 0; providerMs = 0;
  }
  await f.backend.application.drain();
  await writeFile('/tmp/task4b-synthetic-timing.json', JSON.stringify({ environment: 'macOS Node24 loopback; synthetic identity/provider/REST only', samples }, null, 2) + '\n');
}));

test('Already cancelled validated report never starts the real Impression service/provider', options, () => fixture(async f => {
  const controller = new AbortController(); controller.abort();
  const { generateImpressionOnly } = requireLocal('./lib/impression/service.ts');
  await assert.rejects(generateImpressionOnly(REPORT, false, undefined, undefined, controller.signal), { name: 'AbortError' });
  assert.equal(f.h.providerCalls.length, 0);
}));
