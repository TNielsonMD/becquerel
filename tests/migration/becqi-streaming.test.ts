import test, { after, afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { RouteHarness, USER_A, USER_B, REPORT, deferred, requireLocal } from './helpers/route-harness';

const h = new RouteHarness().install();
const { readBecqiStream } = requireLocal('./lib/becqi/stream-client.ts');
const { advanceCaseContext } = requireLocal('./lib/case-context/derive.ts');
const input = { message: 'Discuss the described renal finding.', sessionId: USER_A, turnNumber: 1 };
let releases: any[] = [];
const defaultStream = h.streamProvider;
beforeEach(() => {
  h.member(); h.providerCalls = []; h.streamOptions = []; h.streamProvider = defaultStream; releases = [];
  h.rpc = (name, body) => {
    if (name === 'acquire_becqi_generation') return { allowed: true };
    if (name === 'release_becqi_generation') { releases.push(body); return null; }
    throw new Error('Unexpected RPC');
  };
});
afterEach(() => h.flush());
after(() => h.close());
const completion = { type: 'response.completed', response: { id: 'synthetic-stream-completed', model: 'gpt-6.1-sol', usage: { input_tokens: 100, output_tokens: 20, input_tokens_details: { cached_tokens: 10 }, output_tokens_details: { reasoning_tokens: 3 } } } };

test('real Becqi route incrementally feeds existing parser across UTF-8 splits and accounts only after terminal usage', { timeout: 3000 }, async () => {
  const gate = deferred(); const firstText = deferred(); const events: any[] = [];
  h.streamProvider = async () => ({ async *[Symbol.asyncIterator]() {
    yield { type: 'response.output_text.delta', delta: 'α first ' };
    await gate.promise;
    yield { type: 'response.output_text.delta', delta: 'β final' };
    yield completion;
  } });
  const response = await h.call('becqi', input);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Content-Type'), 'application/x-ndjson');
  assert.equal(response.headers.get('Cache-Control'), 'no-store, max-age=0');
  assert.equal(response.headers.get('X-Accel-Buffering'), 'no');
  const split = response.body!.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({ transform(chunk, controller) { for (const byte of chunk) controller.enqueue(Uint8Array.of(byte)); } }));
  const consume = readBecqiStream(new Response(split), (event: any) => { events.push(event); if (event.type === 'delta') firstText.resolve(); });
  try {
    await firstText.promise;
    assert.deepEqual(events, [{ type: 'delta', text: 'α first ' }]);
    assert.equal(releases.length, 0);
    const pending = h.flush();
    assert.equal(h.tables.member_api_requests.at(-1)!.outcome, 'pending');
    gate.resolve(); await consume; await pending;
    assert.deepEqual(events, [{ type: 'delta', text: 'α first ' }, { type: 'delta', text: 'β final' }, { type: 'done' }]);
    assert.equal(releases.length, 1);
    assert.equal(releases[0].p_user_id, USER_A);
    assert.equal(h.tables.member_api_requests.at(-1)!.outcome, 'success');
    assert.equal(h.tables.member_model_usage.at(-1)!.input_tokens, 100);
    assert.deepEqual(h.streamOptions, [{ logLevel: 'off', maxRetries: 0, timeout: 240000 }]);
    const params = h.providerCalls[0];
    assert.equal(params.model, 'gpt-6.1-sol'); assert.deepEqual(params.reasoning, { effort: 'medium' });
    assert.equal(params.store, false); assert.equal(params.stream, true); assert.equal(params.max_output_tokens, 8000); assert.equal(params.tools, undefined);
    assert.doesNotMatch(JSON.stringify(h.tables.member_api_requests), /α first|β final|Discuss the described/);
  } finally { gate.resolve(); await consume.catch(() => {}); }
});

test('consumer cancellation aborts provider, releases lease once and records interruption without normal completion', { timeout: 3000 }, async () => {
  let providerSignal!: AbortSignal;
  h.streamProvider = async (_params, signal) => {
    providerSignal = signal;
    return { async *[Symbol.asyncIterator]() {
      yield { type: 'response.output_text.delta', delta: 'Partial' };
      await new Promise<void>(resolve => { if (signal.aborted) resolve(); else signal.addEventListener('abort', () => resolve(), { once: true }); });
      signal.throwIfAborted();
    } };
  };
  const response = await h.call('becqi', input);
  const reader = response.body!.getReader(); await reader.read();
  await reader.cancel(); await h.flush();
  assert.equal(providerSignal.aborted, true);
  assert.equal(releases.length, 1);
  const row = h.tables.member_api_requests.at(-1)!;
  assert.equal(row.outcome, 'failed'); assert.equal(row.failure_category, 'interrupted'); assert.equal(row.http_status, 499); assert.equal(row.model_calls, 1);
  assert.ok(!h.tables.member_model_usage.some(usage => usage.request_id === row.id));
});

test('request signal disconnect propagates; provider failure is a safe error event and client parser rejects', { timeout: 3000 }, async () => {
  h.streamProvider = async () => ({ async *[Symbol.asyncIterator]() { yield { type: 'response.output_text.delta', delta: 'Partial' }; throw new Error('SYNTHETIC_PRIVATE_ERROR'); } });
  const failed = await h.call('becqi', input);
  assert.equal(failed.status, 200, 'Headers already sent before provider failure.');
  await assert.rejects(readBecqiStream(failed, () => {}), /couldn.t complete/);
  await h.flush(); assert.equal(h.tables.member_api_requests.at(-1)!.failure_category, 'model_error');
  const abort = new AbortController(); let observed!: AbortSignal;
  h.streamProvider = async (_params, signal) => { observed = signal; return { async *[Symbol.asyncIterator]() { yield { type: 'response.output_text.delta', delta: 'Start' }; await new Promise<void>(resolve => signal.addEventListener('abort', () => resolve(), { once: true })); signal.throwIfAborted(); } }; };
  const response = await h.route('becqi').POST(h.request('becqi', input, 'POST', {}, abort.signal));
  const reader = response.body!.getReader(); await reader.read(); abort.abort();
  while (!(await reader.read()).done) { /* Drain safe terminal event. */ }
  await h.flush(); assert.equal(observed.aborted, true); assert.equal(h.tables.member_api_requests.at(-1)!.failure_category, 'interrupted');
  assert.doesNotMatch(JSON.stringify(h.tables.member_api_requests), /SYNTHETIC_PRIVATE_ERROR/);
});

test('malformed input and rate-limit rejection return JSON before stream without model work', async () => {
  for (const body of [{ ...input, message: '' }, { ...input, history: Array(21).fill({ role: 'user', content: 'Synthetic' }) }, { ...input, userId: USER_B }]) {
    const response = await h.call('becqi', body); assert.equal(response.status, 400); assert.equal((await response.json()).code, 'malformed_request');
  }
  const limited = h.rpc;
  h.rpc = (name, body) => name === 'acquire_becqi_generation' ? { allowed: false, retry_after: 17, concurrent: true } : limited(name, body);
  const response = await h.call('becqi', input);
  assert.equal(response.status, 429); assert.equal(response.headers.get('Retry-After'), '17');
  assert.equal((await response.json()).code, 'rate_limit');
  assert.equal(h.providerCalls.length, 0); assert.equal(releases.length, 0);
});

test('incomplete provider terminal event preserves known usage but records failed generation', async () => {
  h.streamProvider = async () => ({ async *[Symbol.asyncIterator]() { yield { type: 'response.output_text.delta', delta: 'Partial answer' }; yield { type: 'response.incomplete', response: { ...completion.response, id: 'synthetic-incomplete' } }; } });
  const response = await h.call('becqi', input);
  await assert.rejects(readBecqiStream(response, () => {}), /couldn.t complete/);
  await h.flush();
  const row = h.tables.member_api_requests.at(-1)!;
  assert.equal(row.outcome, 'failed'); assert.equal(row.failure_category, 'model_error');
  assert.equal(h.tables.member_model_usage.find(usage => usage.request_id === row.id)!.output_tokens, 20);
  assert.equal(releases.length, 1);
});

test('resource discovery uses real local catalog matching, resources events and at most two cards without model invocation', async () => {
  h.tables.radiographics_concepts = [];
  h.tables.radiographics_article_concepts = [];
  const response = await h.call('becqi', { ...input, message: 'Suggest readings for cirrhosis' });
  const events: any[] = [];
  await readBecqiStream(response, (event: any) => events.push(event));
  assert.ok(events.some(e => e.type === 'delta'));
  const resources = events.find(e => e.type === 'resources')?.resources;
  assert.ok(resources?.length > 0 && resources.length <= 2);
  assert.equal(events.at(-1).type, 'done'); assert.equal(h.providerCalls.length, 0); assert.equal(releases.length, 1);
});

test('current case is snapshotted while general requests and subsequent cases preserve separate context', { timeout: 3000 }, async () => {
  const state = { report: REPORT, original: REPORT, review: null, impressionOnly: null, reviewMode: 'full' };
  const caseA = advanceCaseContext(null, state)!;
  const gate = deferred(); const started = deferred();
  h.streamProvider = async params => ({ async *[Symbol.asyncIterator]() { started.resolve(); yield { type: 'response.output_text.delta', delta: 'Start' }; await gate.promise; yield { ...completion, response: { ...completion.response, id: crypto.randomUUID() } }; } });
  const response = await h.call('becqi', { ...input, caseContext: caseA });
  await started.promise;
  caseA.report.currentFindings = 'Changed workspace after submission';
  try { assert.ok(h.providerCalls[0].input.at(-1).content.includes('SYNTHETIC_MIGRATION_CASE')); assert.ok(!h.providerCalls[0].input.at(-1).content.includes('Changed workspace')); }
  finally { gate.resolve(); await response.text(); await h.flush(); }
  h.streamProvider = defaultStream;
  const caseB = advanceCaseContext(caseA, { ...state, report: 'SYNTHETIC_CASE_B chest finding.', original: 'SYNTHETIC_CASE_B chest finding.' }, true)!;
  await (await h.call('becqi', { ...input, turnNumber: 2, caseContext: caseB, history: [{ role: 'user', content: 'Earlier case question', caseContextId: caseA.id, caseContextVersion: caseA.version }] })).text();
  const next = h.providerCalls.at(-1)!;
  assert.ok(next.input.at(-1).content.includes('SYNTHETIC_CASE_B')); assert.ok(next.input.some((m: any) => m.content.includes('Earlier case question')));
  await (await h.call('becqi', { ...input, turnNumber: 3 })).text();
  assert.match(h.providerCalls.at(-1)!.input.at(-1).content, /No active case/);
});
