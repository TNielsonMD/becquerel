import test from 'node:test';
import assert from 'node:assert/strict';
import { resourceController } from '../../lib/library/browser-state';
import { requestResource, type ResourceTransportDependencies } from '../../lib/library/browser-transport';
import { deferred, USER_A, USER_B } from './helpers/route-harness';
const topic = (key: string) => ({ id: key, topic_key: key, title: key, description: 'Synthetic description', icon_key: null, source: 'learn', saved_at: '2026-01-01' });
const library = { topics: ['alpha', 'beta', 'gamma'].map(topic), articles: [] };
function session(userId = USER_A, token = 'synthetic-token') { return { data: { session: { access_token: token, user: { id: userId }, expires_at: Math.floor(Date.now() / 1000) + 600 } }, error: null } as Awaited<ReturnType<ResourceTransportDependencies['getSession']>>; }
const dependencies = (overrides: Partial<ResourceTransportDependencies> = {}): ResourceTransportDependencies => ({ apiOrigin: 'https://backend.example.invalid', pageOrigin: 'https://frontend.example.invalid', getSession: async () => session(), fetch: async () => Response.json({ ok: true }), ...overrides });
test('Browser uses fixed absolute bearer destination, omits cookies, content and redirects on GET', async () => {
  let calls = 0;
  for (const destination of ['topics', 'articles', 'library'] as const) {
    const result = await requestResource(destination, 'GET', undefined, new AbortController().signal, USER_A, dependencies({ fetch: async (url, init) => {
      calls++; assert.equal(String(url), `https://backend.example.invalid/api/${destination === 'library' ? 'library' : 'saved-' + destination}`); assert.equal(init!.credentials, 'omit'); assert.equal(init!.redirect, 'error'); assert.equal(init!.cache, 'no-store'); assert.equal(init!.body, undefined); assert.deepEqual(init!.headers, { Authorization: 'Bearer synthetic-token' }); return Response.json({ ok: true });
    } })); assert.deepEqual(result, { ok: true });
  } assert.equal(calls, 3);
});
for (const origin of [undefined, '/api', 'https://frontend.example.invalid', 'https://backend.example.invalid/path', 'http://external.invalid', 'https://u:p@backend.invalid']) test('Invalid backend configuration fails without relative fallback: ' + origin, async () => {
  let calls = 0; await assert.rejects(requestResource('topics', 'GET', undefined, new AbortController().signal, USER_A, dependencies({ apiOrigin: origin, fetch: async () => { calls++; throw new Error(); } })), /configured/); assert.equal(calls, 0);
});
test('Identity change while fetching cannot publish another account response', async () => {
  let count = 0;
  await assert.rejects(requestResource('topics', 'GET', undefined, new AbortController().signal, USER_A, dependencies({ getSession: async () => session(++count === 1 ? USER_A : USER_B) })), /Sign in again/);
});
for (const status of [401, 403, 500, 504]) test('Safe transport error and no fallback/retry for HTTP ' + status, async () => {
  let calls = 0; await assert.rejects(requestResource('topics', 'GET', undefined, new AbortController().signal, USER_A, dependencies({ fetch: async () => { calls++; return Response.json({ secret: 'PROVIDER_INTERNAL' }, { status }); } })), error => { assert.doesNotMatch(String(error), /PROVIDER_INTERNAL|synthetic-token/); return true; }); assert.equal(calls, 1);
});
test('Caller cannot inject arbitrary endpoint or mutation into library', async () => {
  const deps = dependencies({ fetch: async () => { throw new Error('Must not fetch'); } });
  await assert.rejects(requestResource('https://attacker.invalid' as never, 'POST', {}, new AbortController().signal, USER_A, deps));
  await assert.rejects(requestResource('library', 'DELETE', {}, new AbortController().signal, USER_A, deps));
});
test('Initial unknown, complete library, empty library and error are distinct; retry recovers', async () => {
  let fail = true;
  const controller = resourceController(async () => { if (fail) throw new Error(); return library; }, true);
  assert.equal(controller.getSnapshot().status, 'loading'); await controller.load(); assert.equal(controller.getSnapshot().status, 'error');
  fail = false; await controller.load(); assert.equal(controller.getSnapshot().status, 'ready'); assert.equal(controller.getSnapshot().topics.length, 3); controller.dispose();
  const empty = resourceController(async () => ({ topics: [], articles: [] }), true); await empty.load(); assert.equal(empty.getSnapshot().status, 'ready'); assert.equal(empty.getSnapshot().topics.length, 0); empty.dispose();
});
test('One failed saved-key read never becomes partially successful state', async () => {
  const controller = resourceController(async collection => { if (collection === 'articles') throw new Error(); return { topicKeys: ['alpha'] }; }, false);
  await controller.load(); assert.equal(controller.getSnapshot().status, 'error'); assert.equal(controller.getSnapshot().topicKeys.size, 0); controller.dispose();
});
test('Duplicate rapid save is locked synchronously and optimistic state rolls back', async () => {
  const gate = deferred<unknown>(); let writes = 0;
  const controller = resourceController(async (_c, method) => { if (method === 'GET') return { topics: [], articles: [] }; writes++; return gate.promise; }, true);
  await controller.load(); const first = controller.mutate('topics', 'alpha', 'POST', {});
  assert.equal(controller.getSnapshot().topicKeys.has('alpha'), true); assert.equal(controller.getSnapshot().pending.size, 1);
  await controller.mutate('topics', 'alpha', 'POST', {}); assert.equal(writes, 1);
  gate.resolve({ ok: false }); await first; assert.equal(controller.getSnapshot().topicKeys.has('alpha'), false); assert.equal(controller.getSnapshot().pending.size, 0); assert.match(controller.getSnapshot().error, /retry/); controller.dispose();
});
test('Failed removal restores original row order, without resurrecting successful other removal', async () => {
  const gate = deferred<unknown>();
  const controller = resourceController(async (_c, method, body) => method === 'GET' ? library : (body as { topicKey: string }).topicKey === 'beta' ? gate.promise : { ok: true }, true);
  await controller.load(); const failed = controller.mutate('topics', 'beta', 'DELETE', { topicKey: 'beta' });
  await controller.mutate('topics', 'alpha', 'DELETE', { topicKey: 'alpha' }); gate.resolve({ ok: false }); await failed;
  assert.deepEqual(controller.getSnapshot().topics.map(row => row.topic_key), ['beta', 'gamma']); controller.dispose();
});
test('A stale initial read cannot overwrite a newer reload', async () => {
  const gate = deferred<unknown>(); let calls = 0;
  const controller = resourceController(async () => ++calls === 1 ? gate.promise : library, true);
  const first = controller.load(); await controller.load(); gate.resolve({ topics: [], articles: [] }); await first;
  assert.equal(controller.getSnapshot().topics.length, 3); controller.dispose();
});
test('Navigation disposal aborts in-flight request and ignores late completion', async () => {
  const gate = deferred<unknown>(); let signal!: AbortSignal;
  const controller = resourceController(async (_c, _m, _b, s) => { signal = s; return gate.promise; }, true);
  const pending = controller.load(); controller.dispose(); assert.equal(signal.aborted, true); gate.resolve(library); await pending; assert.equal(controller.getSnapshot().topics.length, 0);
});
test('Refresh requested during mutation runs only after settlement', async () => {
  const gate = deferred<unknown>(), refreshed = deferred(); let reads = 0;
  const controller = resourceController(async (_c, method) => { if (method === 'GET') { if (++reads === 2) refreshed.resolve(); return library; } return gate.promise; }, true);
  await controller.load(); const mutation = controller.mutate('topics', 'beta', 'DELETE', {}); await controller.load(); assert.equal(reads, 1); gate.resolve({ ok: true }); await mutation; await refreshed.promise; assert.equal(reads, 2); controller.dispose();
});
test('Two owners have independent state, cancellation and attribution', async () => {
  const gate = deferred<unknown>(), a = resourceController(async () => gate.promise, true), b = resourceController(async () => library, true);
  const pending = a.load(); await b.load(); a.dispose(); gate.resolve({ topics: [], articles: [] }); await pending;
  assert.equal(b.getSnapshot().topics.length, 3); b.dispose();
});
test('Concurrent failed removals restore original order in either completion order', async () => {
  for (const reverse of [false, true]) {
    const gates = [deferred<unknown>(), deferred<unknown>()];
    const controller = resourceController(async (_c, method, body) => method === 'GET' ? library : gates[(body as { topicKey: string }).topicKey === 'alpha' ? 0 : 1].promise, true);
    await controller.load(); const a = controller.mutate('topics', 'alpha', 'DELETE', { topicKey: 'alpha' }); const b = controller.mutate('topics', 'beta', 'DELETE', { topicKey: 'beta' });
    gates[reverse ? 1 : 0].resolve({ ok: false }); await (reverse ? b : a); gates[reverse ? 0 : 1].resolve({ ok: false }); await (reverse ? a : b);
    assert.deepEqual(controller.getSnapshot().topics.map(row => row.topic_key), ['alpha', 'beta', 'gamma']); controller.dispose();
  }
});
test('Auth-state invalidation clears old content and locks; late old mutation cannot alter a new lock', async () => {
  const gates = [deferred<unknown>(), deferred<unknown>()]; let writes = 0;
  const controller = resourceController(async (_c, method) => method === 'GET' ? library : gates[writes++].promise, true);
  await controller.load(); const old = controller.mutate('topics', 'alpha', 'DELETE', {});
  controller.invalidate(); assert.equal(controller.getSnapshot().topics.length, 0); assert.equal(controller.getSnapshot().topicKeys.size, 0); assert.equal(controller.getSnapshot().status, 'error');
  await controller.load(); assert.equal(controller.getSnapshot().topics.length, 0);
  assert.equal(controller.resume(), true); await controller.load(); const next = controller.mutate('topics', 'alpha', 'DELETE', {});
  gates[0].resolve({ ok: true }); await old; assert.equal(controller.getSnapshot().pending.size, 1);
  gates[1].resolve({ ok: true }); await next; assert.equal(controller.getSnapshot().pending.size, 0); controller.dispose();
});
for (const kind of ['expired', 'missing', 'different'] as const) test('Session rejected before networking: ' + kind, async () => {
  let calls = 0;
  const value = session(kind === 'different' ? USER_B : USER_A);
  if (kind === 'expired') value.data.session!.expires_at = 1;
  if (kind === 'missing') value.data.session = null;
  await assert.rejects(requestResource('topics', 'GET', undefined, new AbortController().signal, USER_A, dependencies({ getSession: async () => value, fetch: async () => { calls++; return Response.json({}); } })), /Sign in again/); assert.equal(calls, 0);
});
