import test from 'node:test';
import assert from 'node:assert/strict';
import OpenAI from 'openai';
import { createLearnResolver, LearnGenerationTimeoutError } from '../../lib/learn/service';
import { deferred } from './helpers/route-harness';

const topic = (topicKey: string) => ({ topicKey, title: 'Synthetic topic', associations: [], imagingPearls: [], mimics: [], managementImplications: [], boardPearl: null });
const empty = () => ({ found: new Map(), missing: [] });
const lifecycle = (work: Promise<unknown>[], ms = 180000) => ({ sharedDeadlineMs: ms, observeOwnedWork: (promise: Promise<unknown>) => { work.push(promise); } });

test('Independent waiter deadlines: expired initiator cannot cancel surviving waiter or duplicate generation', async () => {
  const entered = deferred(), release = deferred(), joined = deferred(); let count = 0, lookups = 0; let providerSignal!: AbortSignal;
  const owned: Promise<unknown>[] = [], joinOwned: Promise<unknown>[] = [];
  const resolver = createLearnResolver({ lookup: async () => { if (++lookups === 3) joined.resolve(); return empty(); }, save: async () => {}, generate: async (d, signal) => { count++; providerSignal = signal!; entered.resolve(); await release.promise; return topic(d.topicKey); } });
  const a = new AbortController(), b = new AbortController();
  const first = resolver(['shared_topic'], a.signal, lifecycle(owned)); const firstRejected = assert.rejects(first, { name: 'AbortError' });
  await entered.promise;
  const second = resolver(['shared_topic'], b.signal, lifecycle(joinOwned)); await joined.promise;
  a.abort(new DOMException('Synthetic HTTP deadline', 'AbortError')); await firstRejected;
  assert.equal(providerSignal.aborted, false); release.resolve();
  assert.equal((await second).topics[0].topicKey, 'shared_topic'); assert.equal(count, 1); assert.equal(owned.length, 1); assert.equal(joinOwned.length, 0); await Promise.all(owned);
});

test('All waiters leaving after provider start preserves bounded cache completion and releases timer', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const entered = deferred(), release = deferred(); const owned: Promise<unknown>[] = []; let signal!: AbortSignal; let saves = 0;
  const resolver = createLearnResolver({ lookup: async () => empty(), save: async () => { saves++; }, generate: async (d, value) => { signal = value!; entered.resolve(); await release.promise; return topic(d.topicKey); } });
  const a = new AbortController(); const request = resolver(['orphan_topic'], a.signal, lifecycle(owned, 100)); const rejected = assert.rejects(request, { name: 'AbortError' });
  await entered.promise; a.abort(); await rejected; assert.equal(signal.aborted, false);
  release.resolve(); await Promise.all(owned); assert.equal(saves, 1);
  t.mock.timers.tick(1000); assert.equal(signal.aborted, false, 'Successful work clears its independent deadline timer.');
});

test('All waiters gone before generation cancels shared recheck and prevents any model call', async () => {
  const entered = deferred(), release = deferred(); const owned: Promise<unknown>[] = []; let calls = 0, reads = 0; let signal!: AbortSignal;
  const resolver = createLearnResolver({ lookup: async (_keys, value) => { if (++reads === 2) { signal = value!; entered.resolve(); await release.promise; } return empty(); }, save: async () => {}, generate: async d => { calls++; return topic(d.topicKey); } });
  const controller = new AbortController(); const pending = resolver(['cancel_before_model'], controller.signal, lifecycle(owned)); const rejected = assert.rejects(pending, { name: 'AbortError' });
  await entered.promise; controller.abort(); await rejected; assert.equal(signal.aborted, true);
  release.resolve(); await Promise.allSettled(owned); assert.equal(calls, 0);
});

test('Recheck retains a surviving waiter after the initiator leaves', async () => {
  const entered = deferred(), release = deferred(), joined = deferred(); const owned: Promise<unknown>[] = []; let reads = 0, calls = 0;
  const resolver = createLearnResolver({ lookup: async () => { if (++reads === 2) { entered.resolve(); await release.promise; } return empty(); }, save: async () => {}, generate: async d => { calls++; return topic(d.topicKey); } });
  const a = new AbortController(); const first = resolver(['shared_recheck'], a.signal, lifecycle(owned)); const rejected = assert.rejects(first, { name: 'AbortError' }); await entered.promise;
  const b = new AbortController();
  const addListener = b.signal.addEventListener.bind(b.signal);
  b.signal.addEventListener = (...args: Parameters<AbortSignal['addEventListener']>) => { addListener(...args); joined.resolve(); };
  const second = resolver(['shared_recheck'], b.signal, lifecycle([])); await joined.promise;
  a.abort(); await rejected; release.resolve(); assert.equal((await second).topics.length, 1); assert.equal(calls, 1); await Promise.all(owned);
});

test('Both waiters time out; shared logical deadline remains independent and noncooperative completion is observed', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const entered = deferred(), release = deferred(), joined = deferred(); const owned: Promise<unknown>[] = []; let reads = 0, saves = 0; let signal!: AbortSignal;
  const resolver = createLearnResolver({ lookup: async () => { if (++reads === 3) joined.resolve(); return empty(); }, save: async () => { saves++; }, generate: async (d, value) => { signal = value!; entered.resolve(); await release.promise; return topic(d.topicKey); } });
  const a = new AbortController(), b = new AbortController(); const first = resolver(['bounded_orphan'], a.signal, lifecycle(owned, 100)); const one = assert.rejects(first, { name: 'AbortError' }); await entered.promise;
  const second = resolver(['bounded_orphan'], b.signal, lifecycle([])); const two = assert.rejects(second, { name: 'AbortError' }); await joined.promise;
  a.abort(); b.abort(); await Promise.all([one, two]); assert.equal(signal.aborted, false);
  t.mock.timers.tick(100); assert.ok(signal.reason instanceof LearnGenerationTimeoutError);
  const retry = assert.rejects(resolver(['bounded_orphan'], undefined, lifecycle([])), LearnGenerationTimeoutError); await retry;
  release.resolve(); assert.equal((await Promise.allSettled(owned))[0].status, 'rejected'); assert.equal(saves, 0);
});

test('Failed generation clears timer and pending map, permitting a genuine subsequent attempt', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); let count = 0; let signal!: AbortSignal; const owned: Promise<unknown>[] = [];
  const resolver = createLearnResolver({ lookup: async () => empty(), save: async () => {}, generate: async (d, value) => { signal = value!; if (++count === 1) throw new Error('Synthetic model failure'); return topic(d.topicKey); } });
  await assert.rejects(resolver(['retry_topic'], undefined, lifecycle(owned, 100)), /Synthetic model failure/); const firstSignal = signal;
  t.mock.timers.tick(1000); assert.equal(firstSignal.aborted, false);
  assert.equal((await resolver(['retry_topic'], undefined, lifecycle(owned))).topics.length, 1); assert.equal(count, 2); await Promise.allSettled(owned);
});

test('Different topic keys run independently and legacy callers retain the original no-deadline contract', async () => {
  const entered = deferred(), release = deferred(); const signals: (AbortSignal | undefined)[] = [];
  const resolver = createLearnResolver({ lookup: async () => empty(), save: async () => {}, generate: async (d, signal) => { signals.push(signal); if (d.topicKey === 'slow_topic') { entered.resolve(); await release.promise; } return topic(d.topicKey); } });
  const slow = resolver(['slow_topic']); await entered.promise;
  assert.equal((await resolver(['fast_topic'])).topics[0].topicKey, 'fast_topic'); assert.deepEqual(signals, [undefined, undefined]); release.resolve(); await slow;
});

test('Cache recheck can adopt an independently persisted canonical topic without another model call', async () => {
  let reads = 0, generated = 0, saved = 0;
  const resolver = createLearnResolver({ lookup: async () => ++reads === 1 ? empty() : { found: new Map([['already_filled', topic('already_filled')]]), missing: [] }, save: async () => { saved++; }, generate: async d => { generated++; return topic(d.topicKey); } });
  const owned: Promise<unknown>[] = []; assert.equal((await resolver(['already_filled'], undefined, lifecycle(owned))).topics.length, 1); await Promise.all(owned); assert.equal(generated, 0); assert.equal(saved, 0);
});

test('Already cancelled requests perform no initial lookup, save or model invocation', async () => {
  let calls = 0;
  const resolver = createLearnResolver({ lookup: async () => { calls++; return empty(); }, save: async () => { calls++; }, generate: async d => { calls++; return topic(d.topicKey); } });
  const controller = new AbortController(); controller.abort(); await assert.rejects(resolver(['cancelled_topic'], controller.signal, lifecycle([])), { name: 'AbortError' }); assert.equal(calls, 0);
});

test('Installed OpenAI SDK retry sleep is not immediately abortable; abort prevents the next attempt', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const retryEntered = deferred(); let calls = 0;
  const client = new OpenAI({ apiKey: 'synthetic-test-only', maxRetries: 2, fetch: async () => {
    calls++; return new Response('{}', { status: 429, headers: { 'Content-Type': 'application/json', 'retry-after-ms': '1000' } });
  }, logLevel: 'info', logger: { error() {}, warn() {}, debug() {}, info(message: string) { if (message.includes('retrying')) retryEntered.resolve(); } } });
  const controller = new AbortController(); let settled = false;
  const pending = client.responses.create({ model: 'synthetic', input: 'Synthetic generic topic' }, { signal: controller.signal });
  const observed = pending.then(() => { settled = true; }, error => { settled = true; assert.equal(error.name, 'Error'); assert.ok(error instanceof OpenAI.APIUserAbortError); });
  await retryEntered.promise; controller.abort(); t.mock.timers.tick(999); await Promise.resolve(); assert.equal(settled, false);
  t.mock.timers.tick(1); await observed; assert.equal(calls, 1);
});
