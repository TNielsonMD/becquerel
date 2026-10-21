import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { requestSupporting, SupportingTransportError, type SupportingBrowserDependencies } from '../../lib/supporting/browser-transport';
import { createFeedbackSender } from '../../lib/supporting/feedback-state';
import { createLiteratureSearch } from '../../lib/supporting/search-state';
import { interactionActions, supportingPaths, type SupportingOperation } from '../../lib/supporting/contracts';
import type { SuggestedReadingResource } from '../../lib/types';
import { deferred, EXPOSURE, USER_A, USER_B, RouteHarness, requireLocal } from './helpers/route-harness';
const uuid = '10000000-0000-4000-8000-000000000099';
const input = { feedback: { exposureId: EXPOSURE, clientEventId: uuid, feedback: 'useful' }, interaction: { id: uuid, action: 'edit_apply' }, search: { query: '  synthetic renal topic  ' } };
const replies = { feedback: { ok: true, persisted: true }, interaction: { ok: true }, search: { results: [] } };
const session = (id = USER_A) => ({ data: { session: { access_token: id === USER_A ? 'synthetic-a' : 'synthetic-b', user: { id }, expires_at: Math.floor(Date.now() / 1000) + 600 } }, error: null });
function deps(operation: SupportingOperation, overrides: Partial<SupportingBrowserDependencies> = {}): SupportingBrowserDependencies { return { apiOrigin: 'https://backend.example.invalid', pageOrigin: 'https://frontend.example.invalid', getSession: async () => session(), fetch: async () => Response.json(replies[operation]), ...overrides }; }
for (const operation of Object.keys(supportingPaths) as SupportingOperation[]) test('Real supporting transport sends only fixed direct bearer POST: ' + operation, async () => {
  let requests = 0;
  const result = await requestSupporting(operation, input[operation], { expectedUserId: USER_A, keepalive: true }, deps(operation, { fetch: async (url, options) => {
    requests++; assert.equal(String(url), 'https://backend.example.invalid' + supportingPaths[operation]);
    assert.equal(options!.method, 'POST'); assert.equal(options!.credentials, 'omit'); assert.equal(options!.redirect, 'error'); assert.equal(options!.cache, 'no-store'); assert.equal(options!.mode, 'cors');
    assert.equal((options!.headers as Record<string, string>).Authorization, 'Bearer synthetic-a'); assert.equal(options!.keepalive, operation === 'interaction' ? true : undefined);
    const body = JSON.parse(String(options!.body)); assert.equal('userId' in body, false); assert.equal('report' in body, false); assert.equal('caseContext' in body, false);
    assert.deepEqual(body, operation === 'search' ? { query: 'synthetic renal topic' } : input[operation]); return Response.json(replies[operation]);
  } })); assert.deepEqual(result, replies[operation]); assert.equal(requests, 1);
});
for (const origin of [undefined, '/api', 'https://frontend.example.invalid', 'https://backend.invalid/path', 'https://user:pass@backend.invalid', 'http://external.invalid', 'https://*.example.invalid']) test('Bad backend origin fails closed with zero network: ' + origin, async () => {
  let requests = 0; await assert.rejects(requestSupporting('search', input.search, { expectedUserId: USER_A }, deps('search', { apiOrigin: origin, fetch: async () => { requests++; throw new Error(); } })), (error: any) => error.code === 'configuration'); assert.equal(requests, 0);
});
for (const operation of Object.keys(supportingPaths) as SupportingOperation[]) test('Unknown fields never leave browser transport: ' + operation, async () => {
  let calls = 0; await assert.rejects(requestSupporting(operation, { ...input[operation], report: 'SYNTHETIC_FORBIDDEN' }, { expectedUserId: USER_A }, deps(operation, { getSession: async () => { calls++; return session(); } })), (error: any) => error.code === 'request'); assert.equal(calls, 0);
});
for (const kind of ['signed_out', 'expired', 'other_user', 'failure'] as const) test('Session rejected before dispatch: ' + kind, async () => {
  let requests = 0;
  const getSession: SupportingBrowserDependencies['getSession'] = async () => kind === 'signed_out' ? { data: { session: null }, error: null } : kind === 'expired' ? { data: { session: { ...session().data.session, expires_at: 1 } }, error: null } : kind === 'other_user' ? session(USER_B) : Promise.reject(new Error('SYNTHETIC_AUTH_SECRET'));
  await assert.rejects(requestSupporting('interaction', input.interaction, { expectedUserId: USER_A }, deps('interaction', { getSession, fetch: async () => { requests++; return Response.json({}); } })), error => { assert.doesNotMatch(String(error), /SYNTHETIC_AUTH_SECRET|synthetic-a/); return true; }); assert.equal(requests, 0);
});
for (const kind of ['signed_out', 'other_user'] as const) test('Late response cannot cross session transition: ' + kind, async () => {
  let calls = 0;
  await assert.rejects(requestSupporting('search', input.search, { expectedUserId: USER_A }, deps('search', { getSession: async () => ++calls === 1 ? session() : kind === 'signed_out' ? { data: { session: null }, error: null } : session(USER_B) })), (error: any) => error.code === 'session');
});
for (const status of [400,401,403,413,503,504]) test('Sanitized HTTP failure, no fallback/replay: ' + status, async () => {
  let calls = 0; await assert.rejects(requestSupporting('feedback', input.feedback, { expectedUserId: USER_A }, deps('feedback', { fetch: async () => { calls++; return Response.json({ raw: 'SYNTHETIC_PRIVATE_PROVIDER_BODY' }, { status }); } })), error => { assert.doesNotMatch(String(error), /SYNTHETIC_PRIVATE|synthetic-a/); return true; }); assert.equal(calls, 1);
});
for (const operation of Object.keys(supportingPaths) as SupportingOperation[]) test('Malformed successful response is rejected: ' + operation, async () => { await assert.rejects(requestSupporting(operation, input[operation], { expectedUserId: USER_A }, deps(operation, { fetch: async () => Response.json({ ok: true, persisted: false, results: [{ invalid: 'SYNTHETIC_PRIVATE' }] }) })), (error: any) => error.code === 'response'); });
test('Cancellation while non-cooperative session lookup is pending stops dispatch and observes late rejection', async () => {
  const gate = deferred<ReturnType<typeof session>>(), entered = deferred(), abort = new AbortController(); let calls = 0;
  let rejectLate!: (error: Error) => void; const late = new Promise<ReturnType<typeof session>>((_r, reject) => { rejectLate = reject; });
  const pending = requestSupporting('search', input.search, { expectedUserId: USER_A, signal: abort.signal }, deps('search', { getSession: async () => { entered.resolve(); return late; }, fetch: async () => { calls++; return Response.json({}); } }));
  const observed = assert.rejects(pending, (error: any) => error.name === 'AbortError'); await entered.promise; abort.abort(); await observed; rejectLate(new Error('Synthetic late auth failure')); await late.catch(() => {}); assert.equal(calls, 0); gate.resolve(session());
});
test('Browser deadline releases non-cooperative work and clears timer after settlement', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const entered = deferred(), gate = deferred<ReturnType<typeof session>>();
  const pending = requestSupporting('interaction', input.interaction, { expectedUserId: USER_A }, deps('interaction', { getSession: async () => { entered.resolve(); return gate.promise; } }));
  const rejected = assert.rejects(pending, (error: any) => error.code === 'timeout'); await entered.promise; t.mock.timers.tick(25_000); await rejected; gate.resolve(session());
  // Successful completion remains successful when its former budget passes.
  const result = await requestSupporting('feedback', input.feedback, { expectedUserId: USER_A }, deps('feedback')); t.mock.timers.tick(25_000); assert.deepEqual(result, replies.feedback); t.mock.timers.reset();
});
test('Concurrent transports retain separate tokens and owners', async () => {
  const gate = deferred<Response>(), entered = deferred(); const seen: string[] = [];
  const a = requestSupporting('search', input.search, { expectedUserId: USER_A }, deps('search', { fetch: async (_u, options) => { seen.push((options!.headers as any).Authorization); entered.resolve(); return gate.promise; } }));
  await entered.promise; await requestSupporting('search', input.search, { expectedUserId: USER_B }, deps('search', { getSession: async () => session(USER_B), fetch: async (_u, options) => { seen.push((options!.headers as any).Authorization); return Response.json({ results: [] }); } })); gate.resolve(Response.json({ results: [] })); await a; assert.deepEqual(seen, ['Bearer synthetic-a','Bearer synthetic-b']);
});
test('Feedback sender coalesces clicks, serializes explicit changes, and never publishes UI response state', async () => {
  const gate = deferred(), started = deferred(); const values: any[] = []; let ids = 0;
  const sender = createFeedbackSender(async body => { values.push(body); if (values.length === 1) { started.resolve(); await gate.promise; } }, () => String(++ids));
  const a = sender.vote(EXPOSURE, 'useful'); const duplicate = sender.vote(EXPOSURE, 'useful'); assert.equal(a, duplicate);
  const b = sender.vote(EXPOSURE, 'not_useful'); await started.promise; assert.equal(values.length, 1); gate.resolve(); assert.equal(await a, true); assert.equal(await b, true); assert.deepEqual(values.map(value => value.feedback), ['useful','not_useful']); assert.deepEqual(values.map(value => value.clientEventId), ['1','2']);
  await sender.vote(EXPOSURE, 'not_useful'); assert.equal(values.length, 2); sender.dispose();
});
test('Uncertain feedback completion retries the same UUID, without duplicate logical records', async () => {
  const rows = new Set(), ids: string[] = []; let lost = true;
  const sender = createFeedbackSender(async body => { ids.push(body.clientEventId); rows.add(body.clientEventId); if (lost) { lost = false; throw new Error('Synthetic lost response after commit'); } });
  assert.equal(await sender.vote(EXPOSURE, 'useful'), false); assert.equal(await sender.vote(EXPOSURE, 'useful'), true); assert.equal(rows.size, 1); assert.equal(ids[0], ids[1]); sender.dispose();
});
test('Feedback case/owner disposal cancels queued old votes while an independent owner succeeds', async () => {
  const entered = deferred(), gate = deferred(); let started = 0, signal!: AbortSignal;
  const old = createFeedbackSender(async (_body, s) => { signal = s; started++; entered.resolve(); await gate.promise; });
  const active = old.vote(EXPOSURE, 'useful'), queued = old.vote(EXPOSURE, 'not_useful'); await entered.promise; old.dispose(); assert.equal(signal.aborted, true);
  const other = createFeedbackSender(async () => {}); assert.equal(await other.vote(EXPOSURE, 'not_useful'), true); gate.resolve(); await active; assert.equal(await queued, false); assert.equal(started, 1); other.dispose();
});
const resource = (id: string, url = 'https://example.invalid/' + id): SuggestedReadingResource => ({ id, saveKey: id, source: 'radiographics', sourceLabel: 'RadioGraphics', title: id, summary: null, abstractExcerpt: null, publicationYear: null, url, matchedTopicKey: null, matchedTopicTitle: null });
test('Search preserves URL merge ordering and existing local override at duplicate URL', async () => {
  const local = resource('local'), remote = resource('remote'), duplicate = resource('local duplicate', remote.url);
  const controller = createLiteratureSearch(async () => [remote]); await controller.search('  renal topic  ', [local, duplicate]); assert.deepEqual(controller.getSnapshot().results, [duplicate, local]); assert.equal(controller.getSnapshot().searchedQuery, 'renal topic'); controller.dispose();
});
test('Search failure retains local matches and explicit retry succeeds', async () => {
  let fail = true; const controller = createLiteratureSearch(async () => { if (fail) throw new Error(); return [resource('remote')]; });
  await controller.search('query', [resource('local')]); assert.match(controller.getSnapshot().error, /Local matches/); assert.deepEqual(controller.getSnapshot().results, [resource('local')]); fail = false; await controller.search('query', []); assert.equal(controller.getSnapshot().error, ''); assert.deepEqual(controller.getSnapshot().results, [resource('remote')]); controller.dispose();
});
test('Search A never overwrites B; query clear and unmount abort pending work', async () => {
  const gates = [deferred<SuggestedReadingResource[]>(), deferred<SuggestedReadingResource[]>()], signals: AbortSignal[] = [];
  const controller = createLiteratureSearch(async (query, signal) => { signals.push(signal); return gates[query === 'first' ? 0 : 1].promise; });
  const a = controller.search('first', []), b = controller.search('second', []); assert.equal(signals[0].aborted, true); gates[1].resolve([resource('new')]); await b; gates[0].resolve([resource('old')]); await a; assert.deepEqual(controller.getSnapshot().results, [resource('new')]);
  const pendingGate = deferred<SuggestedReadingResource[]>(); const pending = createLiteratureSearch(async (_q, signal) => { signals.push(signal); return pendingGate.promise; }); const request = pending.search('pending', []); pending.clear(); assert.equal(signals[2].aborted, true); pending.dispose(); pendingGate.resolve([resource('late')]); await request; assert.equal(pending.getSnapshot().results, null); controller.dispose();
});
test('Invalid search never calls provider; valid empty result is distinct from failure', async () => {
  let calls = 0; const controller = createLiteratureSearch(async () => { calls++; return []; });
  for (const query of ['', 'x', 'x'.repeat(181)]) await controller.search(query, []); assert.equal(calls, 0); await controller.search('valid', []); assert.equal(calls, 1); assert.deepEqual(controller.getSnapshot().results, []); assert.equal(controller.getSnapshot().error, ''); controller.dispose();
});
test('Account invalidation drops late results and prevents old-owner local fallback', async () => {
  const gate = deferred<SuggestedReadingResource[]>(); let calls = 0; const controller = createLiteratureSearch(async () => { calls++; return gate.promise; });
  const pending = controller.search('query', [resource('old local')]); controller.invalidate(); gate.resolve([resource('old remote')]); await pending; await controller.search('new', [resource('old local')]); assert.equal(calls, 1); assert.equal(controller.getSnapshot().results, null); assert.equal(controller.getSnapshot().blocked, true); controller.dispose();
  const authFailure = createLiteratureSearch(async () => { throw new SupportingTransportError('session'); }); await authFailure.search('query', [resource('private old local')]); assert.equal(authFailure.getSnapshot().results, null); assert.equal(authFailure.getSnapshot().blocked, true); authFailure.dispose();
});
test('Real trackInteraction remains void, UUID-once, best effort and keepalive; producers bind owner', async () => {
  const h = new RouteHarness().install(), calls: any[] = [], settled = deferred();
  h.stubModule('./lib/supporting/browser-transport.ts', { requestSupporting: async (...args: any[]) => { calls.push(args); settled.resolve(); throw new Error('Synthetic delivery failure'); } });
  const { trackInteraction } = requireLocal('./lib/member-analytics/client.ts');
  try { assert.equal(trackInteraction('edit_apply', undefined, undefined, USER_A), undefined); await settled.promise; assert.equal(calls.length, 1); assert.equal(calls[0][0], 'interaction'); assert.match(calls[0][1].id, /^[0-9a-f-]{36}$/); assert.deepEqual(Object.keys(calls[0][1]).sort(), ['action','id']); assert.deepEqual(calls[0][2], { expectedUserId: USER_A, keepalive: true }); trackInteraction('edit_apply'); assert.equal(calls.length, 1); }
  finally { await h.close(); }
  const provider = readFileSync('components/BecquerelApp.tsx', 'utf8'); assert.match(provider, /<SupportingUserProvider userId=\{props.userId\}/); assert.doesNotMatch(provider, /fetch\(["']\/api\/feedback/); assert.match(provider, /void feedbackSender.vote\(item.feedbackId, value\)/);
  for (const file of ['components/ReviewModeControl.tsx','components/SecondLookCard.tsx','lib/member-analytics/view.ts']) assert.match(readFileSync(file,'utf8'), /useInteractionTracking\(/);
  assert.deepEqual(interactionActions, ['learn_open','edits_view','impression_view','impression_copy','mode_full','mode_impression','second_look_rating_edit','edit_apply','impression_apply']);
});
test('Feedback UUID failure remains best effort and never throws into Review controls', async () => { let calls=0;const sender=createFeedbackSender(async()=>{calls++;},()=>{throw new Error('Synthetic unavailable UUID');});assert.equal(await sender.vote(EXPOSURE,'useful'),false);assert.equal(calls,0);sender.dispose(); });
