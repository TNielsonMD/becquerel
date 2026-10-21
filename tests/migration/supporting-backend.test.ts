import test from 'node:test';
import assert from 'node:assert/strict';
import { AuthApiError, type User } from '@supabase/supabase-js';
import { createApplication } from '../../backend/src/app';
import { createBackend, type BackendOptions } from '../../backend/src/lifecycle';
import { ensureAuthorizedMember, ensureAuthorizedProfile } from '../../lib/auth/authorization-policy';
import { canManageSecondLookCatalog } from '../../lib/second-look/catalog';
import { canManageRadiopaedia } from '../../lib/radiopaedia/topicMapping';
import { interactionActions, supportingPaths, type SupportingOperation } from '../../lib/supporting/contracts';
import { supportingHarness, SECOND_EXPOSURE, ARTICLE, SEARCH_ROW } from './helpers/supporting-harness';
import { deferred, EXPOSURE, USER_A, USER_B } from './helpers/route-harness';
import { request, openHttp } from './backend/raw-http';
const FRONTEND = 'http://localhost:39000';
async function fixture(run: (f: ReturnType<typeof supportingHarness> & { port: number; backend: ReturnType<typeof createBackend>; authCalls: () => number }) => Promise<void>, options: BackendOptions = {}) {
  const fixture = supportingHarness(); let authCalls = 0;
  const backend = createBackend({ ...options, supportAllowedOrigins: [FRONTEND], authDependencies: { verifyToken: async token => { authCalls++; return ['invalid', 'expired', 'outage'].includes(token) ? { data: { user: null }, error: new AuthApiError('Synthetic rejected token', token === 'outage' ? 503 : 401, 'bad_jwt') } : { data: { user: { id: token === 'b' ? USER_B : USER_A, email: token === 'b' ? 'member1@example.invalid' : 'member0@example.invalid' } as User }, error: null }; }, authorizeMember: ensureAuthorizedMember, authorizeUser: ensureAuthorizedProfile, developerPermission: canManageSecondLookCatalog, mappingPermission: canManageRadiopaedia } });
  const { port } = await backend.listen(), revoke = (await import('./backend/loopback-preload.mjs' as string)).allowBackendPort(port);
  try { await run({ ...fixture, port, backend, authCalls: () => authCalls }); await backend.application.drain(); }
  finally { await backend.shutdown(); revoke(); await fixture.close(); assert.equal(backend.application.pendingWork(), 0); }
}
async function post(port: number, operation: SupportingOperation, body: unknown, token = 'a', extra: string[] = []) {
  const text = JSON.stringify(body);
  const result = await request(port, supportingPaths[operation], ['Origin: ' + FRONTEND, ...(token ? ['Authorization: Bearer ' + token] : []), 'Content-Type: application/json', 'Content-Length: ' + Buffer.byteLength(text), ...extra], 'POST', text);
  return { ...result, body: result.body as any };
}
const feedback = (type = 'useful', clientEventId = crypto.randomUUID(), exposureId = EXPOSURE) => ({ exposureId, clientEventId, feedback: type });
const interaction = (action = 'edit_apply', extra: object = {}) => ({ id: crypto.randomUUID(), action, ...extra });
const baseInput: Record<SupportingOperation, unknown> = { feedback: feedback(), interaction: interaction(), search: { query: 'Synthetic renal mass' } };
const tableSnapshot = (h: ReturnType<typeof supportingHarness>['h']) => structuredClone({ events: h.tables.second_look_feedback_events, utility: h.tables.second_look_user_utility_state, interactions: h.tables.member_interactions });
for (const type of ['useful', 'not_useful']) test('Feedback legacy/Node success, duplicate and changed-vote parity: ' + type, () => fixture(async f => {
  const input = feedback(type), original = tableSnapshot(f.h);
  const legacy = await f.h.call('feedback', input); const expected = tableSnapshot(f.h);
  Object.assign(f.h.tables, { second_look_feedback_events: original.events, second_look_user_utility_state: original.utility });
  const node = await post(f.port, 'feedback', input); assert.equal(node.status, legacy.status); assert.deepEqual(node.body, await legacy.json()); assert.deepEqual(tableSnapshot(f.h), expected);
  await post(f.port, 'feedback', input); assert.equal(f.h.tables.second_look_feedback_events.length, 1);
  const changed = feedback(type === 'useful' ? 'not_useful' : 'useful'); await post(f.port, 'feedback', changed); assert.equal(f.h.tables.second_look_feedback_events.length, 2); assert.equal(f.h.tables.second_look_user_utility_state[0].utility_state, changed.feedback);
  assert.equal(f.h.providerCalls.length + f.h.tables.member_api_requests.length + f.h.tables.member_model_usage.length + f.embeddingCalls.length, 0);
}));
for (const input of [feedback('checked'), { ...feedback(), exposureId: 'invalid' }, { ...feedback(), clientEventId: 'invalid' }, { ...feedback(), userId: USER_B }, { ...feedback(), report: 'SYNTHETIC_FORBIDDEN' }, feedback('useful', crypto.randomUUID(), SECOND_EXPOSURE), feedback('useful', crypto.randomUUID(), crypto.randomUUID())]) test('Feedback invalid/foreign legacy parity: ' + JSON.stringify(input), () => fixture(async f => {
  const legacy = await f.h.call('feedback', input), node = await post(f.port, 'feedback', input);
  assert.equal(node.status, legacy.status); assert.deepEqual(node.body, await legacy.json()); assert.equal(f.h.tables.second_look_feedback_events.length, 0); assert.doesNotMatch(JSON.stringify(node.body), /Synthetic owner|SUPABASE|stack/);
}));
test('RPC failures preserve safe legacy feedback failure contract', () => fixture(async f => {
  f.h.failures.add('rpc/record_second_look_feedback'); const input = feedback();
  assert.deepEqual((await post(f.port, 'feedback', input)).body, await (await f.h.call('feedback', input)).json()); assert.equal((await post(f.port, 'feedback', input)).status, 400);
}));
for (const action of interactionActions) test('Interaction exact action and legacy database/response parity: ' + action, () => fixture(async f => {
  const input = interaction(action), legacy = await f.h.call('analytics/events', input), expected = structuredClone(f.h.tables.member_interactions); f.h.tables.member_interactions = [];
  const node = await post(f.port, 'interaction', input); assert.equal(node.status, legacy.status); assert.deepEqual(node.body, await legacy.json());
  // Random database-created IDs are absent: the logical event UUID is client-owned.
  assert.deepEqual(f.h.tables.member_interactions, expected); await post(f.port, 'interaction', input); assert.equal(f.h.tables.member_interactions.length, 1);
}));
for (const input of [{ action: 'edits_view' }, { id: 'invalid', action: 'edits_view' }, { id: crypto.randomUUID() }, interaction('unknown'), interaction('learn_open', { topicKey: 'x' }), interaction('learn_open', { topicKey: 'not_a_known_synthetic_topic' }), interaction('edit_apply', { topicKey: 'cirrhosis' }), interaction('edits_view', { exposureId: SECOND_EXPOSURE }), interaction('edits_view', { exposureId: crypto.randomUUID() }), interaction('edits_view', { report: 'SYNTHETIC_FORBIDDEN' }), interaction('edit_apply', { user_id: USER_B })]) test('Interaction validation/ownership parity: ' + JSON.stringify(input), () => fixture(async f => {
  const legacy = await f.h.call('analytics/events', input), node = await post(f.port, 'interaction', input); assert.equal(node.status, legacy.status); assert.deepEqual(node.body, await legacy.json()); assert.equal(f.h.tables.member_interactions.length, 0);
}));
test('Owned exposure and canonical Learn topic retain accepted associations', () => fixture(async f => {
  for (const input of [interaction('second_look_rating_edit', { exposureId: EXPOSURE }), interaction('learn_open', { topicKey: 'cirrhosis' })]) {
    const legacy = await f.h.call('analytics/events', input), node = await post(f.port, 'interaction', input); assert.equal(node.status, 200); assert.deepEqual(node.body, await legacy.json());
  }
  assert.equal(f.h.tables.member_interactions.length, 2); assert.ok(f.h.tables.member_interactions.every(row => row.user_id === USER_A));
}));
test('Global interaction UUID collision suppresses another owner without adoption or disclosure', () => fixture(async f => {
  const input = interaction(); await post(f.port, 'interaction', input); const original = structuredClone(f.h.tables.member_interactions);
  const b = await post(f.port, 'interaction', { ...input, action: 'mode_full' }, 'b'); assert.equal(b.status, 200); assert.deepEqual(b.body, { ok: true }); assert.deepEqual(f.h.tables.member_interactions, original);
}));
for (const table of ['second_look_exposures', 'member_interactions']) test('Interaction read/write failures match legacy: ' + table, () => fixture(async f => {
  f.h.failures.add(table); const input = interaction('edits_view', table === 'second_look_exposures' ? { exposureId: EXPOSURE } : {}), legacy = await f.h.call('analytics/events', input), node = await post(f.port, 'interaction', input); assert.equal(node.status, 400); assert.deepEqual(node.body, await legacy.json());
}));
for (const input of [{ query: '  Synthetic renal mass  ' }, { query: 'ab' }, { query: 'x'.repeat(180) }, { query: 'x' }, { query: 'x'.repeat(181) }, { query: '' }, { query: 42 }, {}, { query: 'valid', caseContext: 'SYNTHETIC_FORBIDDEN' }]) test('Search input and resource contract legacy parity: ' + JSON.stringify(input), () => fixture(async f => {
  const legacy = await f.h.call('radiographics/search', input), node = await post(f.port, 'search', input); assert.equal(node.status, legacy.status); assert.deepEqual(node.body, await legacy.json());
  if (node.status === 200) {
    assert.equal(node.body.results[0].id, ARTICLE); assert.equal(node.body.results[0].saveKey, `radiographics_article_${ARTICLE.replaceAll('-', '_')}`); assert.equal(node.body.results[0].abstractExcerpt, 'Synthetic abstract excerpt.');
    for (const call of f.embeddingCalls) { assert.equal(call.params.model, 'text-embedding-3-small'); assert.equal(call.params.dimensions, 1536); assert.equal(call.params.encoding_format, 'float'); assert.equal(call.params.input, String(input.query).trim()); }
    const rpc = f.h.calls.filter(call => call.table === 'rpc/search_radiographics_articles'); assert.equal(rpc.length, 2); assert.deepEqual(rpc[0].body, rpc[1].body); assert.equal(rpc[1].body.result_limit, 6);
  } else assert.equal(f.embeddingCalls.length, 0);
  assert.equal(f.h.tables.member_api_requests.length + f.h.tables.member_model_usage.length, 0);
}));
for (const failure of ['empty', 'catalog', 'embedding', 'rpc', 'no_matches', 'abstract']) test('Search retrieval fallback and order parity: ' + failure, () => fixture(async f => {
  if (failure === 'empty') f.h.tables.radiographics_articles = [];
  if (failure === 'catalog') f.h.failures.add('radiographics_articles');
  if (failure === 'embedding') f.client.embeddings.create = async () => { throw new Error('SYNTHETIC_PROVIDER_SECRET'); };
  if (failure === 'rpc') f.h.failures.add('rpc/search_radiographics_articles');
  const rpc = f.h.rpc;
  if (failure === 'no_matches') f.h.rpc = async (name, body) => name === 'search_radiographics_articles' ? [] : rpc(name, body);
  if (failure === 'abstract') { const wire = f.h.fetch; f.h.fetch = async (input, init) => { const request = new Request(input, init); if (request.method === 'GET' && request.url.includes('select=id%2Cabstract')) return Response.json({ message: 'Synthetic abstract unavailable' }, { status: 400 }); return wire(input, init); }; }
  const legacy = await f.h.call('radiographics/search', { query: 'valid query' }), node = await post(f.port, 'search', { query: 'valid query' }); assert.equal(node.status, 200); assert.deepEqual(node.body, await legacy.json());
  if (['empty', 'catalog'].includes(failure)) assert.equal(f.embeddingCalls.length, 0);
  if (failure === 'abstract') assert.equal(node.body.results[0].abstractExcerpt, null); else assert.deepEqual(node.body.results, []);
}));
for (const operation of Object.keys(supportingPaths) as SupportingOperation[]) test('Authentication, membership, HTTP and CORS boundaries: ' + operation, () => fixture(async f => {
  const path = supportingPaths[operation], input = baseInput[operation];
  for (const token of ['', 'invalid', 'expired']) { const r = await post(f.port, operation, input, token); assert.equal(r.status, 401); assert.equal(r.headers['access-control-allow-origin'], FRONTEND); }
  f.h.tables.allowed_users[0].is_active = false; assert.equal((await post(f.port, operation, input)).status, 403); f.h.tables.allowed_users[0].is_active = true;
  assert.equal((await request(f.port, path, ['Authorization: Bearer a'], 'GET')).status, 405);
  assert.equal((await post(f.port, operation, input, 'a', ['Authorization: Bearer b'])).status, 401);
  assert.equal((await post(f.port, operation, {}, 'a', ['Content-Encoding: gzip'])).status, 415);
  assert.equal((await request(f.port, path, ['Origin: ' + FRONTEND, 'Authorization: Bearer a', 'Content-Length: 8192'], 'POST')).status, 413);
  const before = f.authCalls(), effects = f.h.calls.length + f.embeddingCalls.length;
  const preflight = await request(f.port, path, ['Origin: ' + FRONTEND, 'Access-Control-Request-Method: POST', 'Access-Control-Request-Headers: authorization,content-type'], 'OPTIONS');
  assert.equal(preflight.status, 204); assert.equal(preflight.headers['access-control-allow-origin'], FRONTEND); assert.equal(preflight.headers['access-control-allow-credentials'], undefined); assert.match(preflight.headers.vary, /Origin/);
  for (const headers of [[], ['Origin: null'], ['Origin: https://unapproved.invalid'], ['Origin: ' + FRONTEND, 'Access-Control-Request-Method: DELETE'], ['Origin: ' + FRONTEND, 'Access-Control-Request-Method: POST', 'Access-Control-Request-Headers: authorization,x-extra'], ['Origin: ' + FRONTEND, 'Access-Control-Request-Method: POST', 'Access-Control-Request-Headers: authorization', 'Access-Control-Request-Private-Network: true']]) assert.ok([400, 403].includes((await request(f.port, path, headers, 'OPTIONS')).status));
  assert.equal(f.authCalls(), before); assert.equal(f.h.calls.length + f.embeddingCalls.length, effects);
  assert.equal((await request(f.port, path, ['Origin: https://unapproved.invalid'], 'POST')).status, 403); assert.equal(f.authCalls(), before);
  assert.equal((await request(f.port, '/api/unimplemented')).status, 404);
}));
for (const path of ['/health','/auth/me','/api/review','/api/impression','/api/becqi','/api/developer/database','/api/radiopaedia-mappings','/api/learn','/api/saved-topics']) test('Supporting CORS does not expand other endpoint families: ' + path, () => fixture(async f => {
  const result = await request(f.port, path, ['Origin: ' + FRONTEND, 'Access-Control-Request-Method: POST', 'Access-Control-Request-Headers: authorization,content-type'], 'OPTIONS'); assert.equal(result.headers['access-control-allow-origin'], undefined);
}));

for (const operation of Object.keys(supportingPaths) as SupportingOperation[]) test('Provider service failure and malformed JSON retain safe CORS: ' + operation, () => fixture(async f => {
  const result = await post(f.port, operation, baseInput[operation], 'outage'); assert.equal(result.status, 503); assert.equal(result.headers['access-control-allow-origin'], FRONTEND); assert.equal(f.h.calls.length, 0);
  const malformed = await request(f.port, supportingPaths[operation], ['Origin: ' + FRONTEND, 'Authorization: Bearer a', 'Content-Length: 1'], 'POST', '{'); assert.equal(malformed.status, 400); assert.equal(malformed.headers['access-control-allow-origin'], FRONTEND);
}));
for (const [key, maximum] of [['feedbackDeadlineMs', 60000], ['interactionDeadlineMs', 60000], ['searchDeadlineMs', 180000]] as const) test('Supporting deadline configuration bounded: ' + key, () => {
  for (const value of [0, -1, .5, NaN, Infinity, maximum + 1]) assert.throws(() => createApplication({ [key]: value }), /Invalid supporting/);
  assert.equal(createApplication({ [key]: 1 }).pendingWork(), 0); assert.equal(createApplication({ [key]: maximum }).pendingWork(), 0);
});
for (const origin of ['*','https://*.example.invalid','http://external.invalid','https://user:pass@example.invalid','https://example.invalid/path','https://example.invalid/?q=x','https://example.invalid/#fragment','null']) test('Supporting origin configuration fails closed: ' + origin, () => assert.throws(() => createApplication({ supportAllowedOrigins: [origin] }), /Invalid Learn frontend origins/));

test('Timed-out feedback RPC can commit late; retry uses original event and does not double-update', { timeout: 15000 }, () => fixture(async f => {
  const entered = deferred(), release = deferred(), rpc = f.h.rpc, input = feedback();
  f.h.rpc = async (name, body) => { if (name === 'record_second_look_feedback') { entered.resolve(); await release.promise; } return rpc(name, body); };
  const pending = post(f.port, 'feedback', input);
  try { await entered.promise; const result = await pending; assert.equal(result.status, 504); assert.equal(result.body.error.code, 'feedback_timeout'); assert.equal(result.headers['access-control-allow-origin'], FRONTEND); assert.ok(f.backend.application.pendingWork() > 0); }
  finally { release.resolve(); await pending; await f.backend.application.drain(); }
  assert.equal(f.h.tables.second_look_feedback_events.length, 1); assert.equal((await post(f.port, 'feedback', input)).status, 200); assert.equal(f.h.tables.second_look_feedback_events.length, 1); assert.equal(f.h.tables.second_look_feedback_events[0].user_id, USER_A);
  assert.equal(f.h.tables.member_model_usage.length + f.h.tables.member_api_requests.length, 0);
}, { feedbackDeadlineMs: 35 }));

test('Timed-out interaction insert remains observed and idempotent after late commit', { timeout: 15000 }, () => fixture(async f => {
  const entered = deferred(), release = deferred(), wire = f.h.fetch, input = interaction();
  f.h.fetch = async (raw, init) => { const req = new Request(raw, init); if (req.method === 'POST' && req.url.includes('/rest/v1/member_interactions')) { entered.resolve(); await release.promise; } return wire(req); };
  const pending = post(f.port, 'interaction', input);
  try { await entered.promise; const result = await pending; assert.equal(result.status, 504); assert.equal(result.body.error.code, 'interaction_timeout'); assert.ok(f.backend.application.pendingWork() > 0); }
  finally { release.resolve(); await pending; await f.backend.application.drain(); }
  assert.equal(f.h.tables.member_interactions.length, 1); await post(f.port, 'interaction', input); assert.equal(f.h.tables.member_interactions.length, 1); assert.equal(f.h.tables.member_interactions[0].user_id, USER_A);
}, { interactionDeadlineMs: 35 }));

for (const stage of ['catalog','embedding','abstract'] as const) test('Search cancellation is not disguised as an empty successful result: ' + stage, { timeout: 15000 }, () => fixture(async f => {
  const entered = deferred(), release = deferred(), wire = f.h.fetch, embed = f.client.embeddings.create;
  if (stage === 'embedding') f.client.embeddings.create = async (...args: any[]) => { entered.resolve(); await release.promise; return embed(...args); };
  else f.h.fetch = async (input, init) => { const req = new Request(input, init), url = new URL(req.url); if (req.url.includes('/rest/v1/radiographics_articles') && (stage === 'catalog' ? req.method === 'HEAD' : url.searchParams.get('select') === 'id,abstract')) { entered.resolve(); await release.promise; } return wire(req); };
  const pending = post(f.port, 'search', { query: 'Synthetic timed search' });
  try { await entered.promise; const result = await pending; assert.equal(result.status, 504); assert.equal(result.body.error.code, 'search_timeout'); assert.equal('results' in result.body, false); assert.ok(f.backend.application.pendingWork() > 0); }
  finally { release.resolve(); await pending; await f.backend.application.drain(); }
  if (stage === 'catalog') assert.equal(f.embeddingCalls.length, 0);
  if (stage === 'embedding') assert.equal(f.h.calls.filter(call => call.table === 'rpc/search_radiographics_articles').length, 0);
  assert.equal(f.h.tables.member_api_requests.length + f.h.tables.member_model_usage.length, 0);
}, { searchDeadlineMs: 35 }));

test('Disconnected search stops follow-on RPC, while another owner search completes', { timeout: 15000 }, () => fixture(async f => {
  const entered = deferred(), aborted = deferred(), release = deferred(), embed = f.client.embeddings.create;
  f.client.embeddings.create = async (params: any, options: any) => { if (params.input === 'held synthetic search') { entered.resolve(); options.signal.addEventListener('abort', () => aborted.resolve(), { once: true }); await release.promise; } return embed(params, options); };
  const text = JSON.stringify({ query: 'held synthetic search' });
  const client = openHttp(f.port, `POST /api/radiographics/search HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer a\r\nContent-Length: ${Buffer.byteLength(text)}\r\n\r\n${text}`);
  const observed = client.response.catch(() => null);
  try { await Promise.race([entered.promise, client.response.then(result => { throw new Error('Early HTTP response: '+result.status+' '+JSON.stringify(result.body)); })]); client.socket.destroy(new Error('Synthetic client disconnect')); await aborted.promise; const other = await post(f.port, 'search', { query: 'other synthetic search' }, 'b'); assert.equal(other.status, 200); }
  finally { release.resolve(); await observed; await f.backend.application.drain(); }
  assert.equal(f.h.calls.filter(call => call.table === 'rpc/search_radiographics_articles').length, 1); assert.equal(f.h.tables.member_api_requests.length, 0);
}));

test('Cancellation during exposure lookup stops interaction insert', { timeout: 15000 }, () => fixture(async f => {
  const entered = deferred(), release = deferred(), wire = f.h.fetch;
  f.h.fetch = async (input, init) => { const req = new Request(input, init); if (req.url.includes('/rest/v1/second_look_exposures')) { entered.resolve(); await release.promise; } return wire(req); };
  const pending = post(f.port, 'interaction', interaction('second_look_rating_edit', { exposureId: EXPOSURE }));
  try { await entered.promise; assert.equal((await pending).status, 504); }
  finally { release.resolve(); await pending; await f.backend.application.drain(); }
  assert.equal(f.h.tables.member_interactions.length, 0);
}, { interactionDeadlineMs: 35 }));

test('Graceful shutdown remains bounded with an accepted non-cooperative feedback RPC', { timeout: 15000 }, () => fixture(async f => {
  const entered = deferred(), release = deferred(), rpc = f.h.rpc;
  f.h.rpc = async (name, body) => { entered.resolve(); await release.promise; return rpc(name, body); };
  const pending = post(f.port, 'feedback', feedback()).catch(() => null);
  try { await entered.promise; assert.equal((await f.backend.shutdown()).forced, true); assert.ok(f.backend.application.pendingWork() > 0); }
  finally { release.resolve(); await pending; await f.backend.application.drain(); }
  assert.equal(f.h.tables.second_look_feedback_events[0].user_id, USER_A);
}, { shutdownGraceMs: 30 }));

test('Concurrent valid events retain independent owner attribution and separate feedback UUIDs', () => fixture(async f => {
  const [a,b,c,d] = await Promise.all([post(f.port, 'interaction', interaction()), post(f.port, 'interaction', interaction('mode_full'), 'b'), post(f.port, 'feedback', feedback()), post(f.port, 'feedback', feedback('not_useful', crypto.randomUUID(), SECOND_EXPOSURE), 'b')]);
  assert.ok([a,b,c,d].every(result => result.status === 200)); assert.deepEqual(f.h.tables.member_interactions.map(row => row.user_id).sort(), [USER_A,USER_B]); assert.deepEqual(f.h.tables.second_look_feedback_events.map(row => row.user_id).sort(), [USER_A,USER_B]);
}));

test('Listening feedback/interaction routes execute actual SQL: ownership, atomic utility, uncertain commit and collisions', { timeout: 30000 }, () => fixture(async f => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { readFile } = await import('node:fs/promises');
  const { initializeSecondLookDatabase, exposure, persist } = await import('./helpers/second-look-database');
  const db = new PGlite();
  try {
    await initializeSecondLookDatabase(db);
    await db.exec('create table profiles(user_id uuid primary key);');
    await db.exec(await readFile('supabase/migrations/20261004120000_member_analytics.sql','utf8'));
    await persist(db, USER_A, 'supporting-owned-operation', [{ ...exposure(), id: EXPOSURE }]);
    await persist(db, USER_B, 'supporting-owned-operation', [{ ...exposure(), id: SECOND_EXPOSURE }]);
    const originalRpc = f.h.rpc;
    const sqlRpc = async (name: string, body: any) => {
      if (name !== 'record_second_look_feedback') return originalRpc(name, body);
      await db.query('select record_second_look_feedback($1,$2,$3,$4)', [body.p_user_id, body.p_exposure_id, body.p_client_event_id, body.p_feedback_type]); return null;
    };
    f.h.rpc = sqlRpc;
    const wire = f.h.fetch;
    f.h.fetch = async (input, init) => {
      const req = new Request(input, init), url = new URL(req.url);
      if (req.method === 'POST' && url.pathname === '/rest/v1/member_interactions') {
        const body = await req.json();
        await db.query('insert into member_interactions(id,user_id,action,exposure_id,topic_key) values($1,$2,$3,$4,$5) on conflict(id) do nothing', [body.id,body.user_id,body.action,body.exposure_id,body.topic_key]); return Response.json(null);
      }
      return wire(req);
    };
    const count = async () => (await db.query<{ count: number }>('select count(*)::int count from second_look_feedback_events')).rows[0].count;
    const rating = async (user: string) => (await db.query<{ utility_state: string }>('select utility_state from second_look_user_utility_state where user_id=$1',[user])).rows[0].utility_state;
    const input = feedback(); assert.equal((await post(f.port,'feedback',input)).status,200); assert.equal(await count(),1); assert.equal(await rating(USER_A),'useful');
    await post(f.port,'feedback',input); assert.equal(await count(),1);
    const changed = feedback('not_useful'); await post(f.port,'feedback',changed); assert.equal(await rating(USER_A),'not_useful');
    assert.equal((await post(f.port,'feedback',feedback(), 'b')).status,400); assert.equal(await count(),2);
    // Existing global client_event_id collision: legitimate B exposure is not
    // adopted, but its distinct event can be suppressed. No schema change here.
    assert.equal((await post(f.port,'feedback',feedback('useful',input.clientEventId,SECOND_EXPOSURE),'b')).status,200); assert.equal(await rating(USER_B),'unrated'); assert.equal(await count(),2);
    const legacy = await f.h.call('feedback',feedback()); assert.equal(legacy.status,200); assert.equal(await rating(USER_A),'useful');
    // Fault after event insertion proves actual RPC transaction rollback.
    await db.exec("create function synthetic_utility_fault() returns trigger language plpgsql as $$ begin raise exception 'Synthetic utility failure'; end $$; create trigger synthetic_utility_failure before update on second_look_user_utility_state for each row execute function synthetic_utility_fault();");
    const before = await count(); assert.equal((await post(f.port,'feedback',feedback('not_useful'))).status,400); assert.equal(await count(),before); assert.equal(await rating(USER_A),'useful');
    await db.exec('drop trigger synthetic_utility_failure on second_look_user_utility_state; drop function synthetic_utility_fault();');
    // Actual commit followed by a lost RPC acknowledgement.
    let lose = true; const uncertain = feedback('not_useful');
    f.h.rpc = async (name, body) => { await sqlRpc(name,body); if (lose) { lose=false; throw new Error('Synthetic lost acknowledgement'); } return null; };
    assert.equal((await post(f.port,'feedback',uncertain)).status,400); assert.equal(await count(),before+1); assert.equal((await post(f.port,'feedback',uncertain)).status,200); assert.equal(await count(),before+1);
    // Actual commit, held transport response, HTTP deadline, then safe retry.
    const entered = deferred(), release = deferred(), late = feedback();
    f.h.rpc = async (name,body) => { await sqlRpc(name,body); entered.resolve(); await release.promise; return null; };
    const pending = post(f.port,'feedback',late); try { await entered.promise; assert.equal((await pending).status,504); assert.equal(await count(),before+2); } finally { release.resolve(); await pending; await f.backend.application.drain(); }
    f.h.rpc=sqlRpc; await post(f.port,'feedback',late); assert.equal(await count(),before+2);
    const event = interaction('learn_open',{topicKey:'cirrhosis'}); await post(f.port,'interaction',event); await post(f.port,'interaction',event); await post(f.port,'interaction',{...event,action:'mode_full'},'b');
    const events = await db.query<{user_id:string;action:string}>('select user_id,action from member_interactions'); assert.deepEqual(events.rows,[{user_id:USER_A,action:'learn_open'}]);
    assert.equal((await post(f.port,'interaction',interaction('second_look_rating_edit',{exposureId:SECOND_EXPOSURE}))).status,400);
    await db.exec('set role authenticated'); await assert.rejects(db.query('select record_second_look_feedback($1,$2,$3,$4)',[USER_A,EXPOSURE,crypto.randomUUID(),'useful']),/permission denied/); await assert.rejects(db.query('select * from member_interactions'),/permission denied/); await db.exec('reset role');
    assert.equal(f.h.tables.member_api_requests.length + f.h.tables.member_model_usage.length + f.embeddingCalls.length,0);
  } finally { await db.close(); }
}, { feedbackDeadlineMs: 250 }));

test('Compiled supporting APIs run outside Next: bearer, CORS, SQL-wire effects, embedding, deadlines and shutdown', { timeout: 30000 }, async () => {
  const { spawn, spawnSync } = await import('node:child_process');
  const { mkdtemp, cp, rm } = await import('node:fs/promises');
  const { resolve, join } = await import('node:path'); const { tmpdir } = await import('node:os');
  const build = spawnSync(process.execPath,['backend/build.mjs'],{encoding:'utf8',timeout:15000}); assert.equal(build.status,0,build.stderr);
  const directory = await mkdtemp(join(tmpdir(),'becquerel-compiled-support-')); await cp('backend/dist',directory,{recursive:true});
  try {
    for(const mode of ['normal','feedback-timeout','search-timeout','shutdown-pending']){
      const child=spawn(process.execPath,['--conditions=react-server','--import',resolve('tests/migration/helpers/offline-preload.mjs'),resolve('tests/migration/backend/compiled-supporting-fixture.cjs'),join(directory,'backend.cjs'),mode],{cwd:directory,env:{PATH:process.env.PATH,NODE_ENV:'production'},stdio:['ignore','pipe','pipe','ipc']});
      const events:any[]=[],listeners=new Set<()=>void>();let stderr='',stdout=''; child.stderr!.on('data',chunk=>{stderr+=chunk;});child.stdout!.on('data',chunk=>{stdout+=chunk;});child.on('message',value=>{events.push(value);for(const listener of [...listeners])listener();});
      const exited=new Promise<number|null>(resolveExit=>child.once('exit',resolveExit));
      const event=(name:string,id?:number)=>new Promise<any>((resolveEvent,reject)=>{const timer=setTimeout(()=>{listeners.delete(check);reject(new Error('Compiled fixture event timeout: '+name));},5000);const check=()=>{const found=events.find(item=>item.event===name&&(id===undefined||item.id===id));if(found){listeners.delete(check);clearTimeout(timer);resolveEvent(found);}};listeners.add(check);check();});
      let id=0;const command=(command:string,extra:object={})=>{const value=++id;child.send({command,id:value,...extra});return event('reply',value);};let revoke=()=>{};
      try {
        const {port}=await event('ready');revoke=(await import('./backend/loopback-preload.mjs' as string)).allowBackendPort(port);
        assert.equal((await request(port)).status,200);assert.equal((await request(port,'/auth/me',['Authorization: Bearer a'])).status,200);
        const preflight=await request(port,'/api/feedback',['Origin: '+FRONTEND,'Access-Control-Request-Method: POST','Access-Control-Request-Headers: authorization,content-type'],'OPTIONS');assert.equal(preflight.status,204);
        assert.equal((await post(port,'feedback',feedback(),'')).status,401);
        if(mode==='normal'){
          const value=feedback();assert.equal((await post(port,'feedback',value)).status,200);assert.equal((await post(port,'feedback',value)).status,200);assert.equal((await post(port,'feedback',feedback(),'b')).status,400);
          const action=interaction('learn_open',{topicKey:'cirrhosis'});assert.equal((await post(port,'interaction',action)).status,200);assert.equal((await post(port,'interaction',action)).status,200);
          const result=await post(port,'search',{query:'SYNTHETIC_COMPILED_QUERY'});assert.equal(result.status,200);assert.equal(result.body.results[0].id,ARTICLE);assert.equal(result.body.results[0].abstractExcerpt,'Synthetic compiled abstract');
          const snapshot=await command('drain');assert.equal(snapshot.feedback.length,1);assert.equal(snapshot.feedback[0].user_id,USER_A);assert.equal(snapshot.interactions.length,1);assert.equal(snapshot.embeddingCalls,1);assert.equal(snapshot.searchCalls,1);assert.equal(snapshot.ledger.length+snapshot.usage.length,0);assert.equal(snapshot.unexpectedRequests+snapshot.pendingWork,0);
          await command('deactivate');assert.equal((await post(port,'search',{query:'valid'})).status,403);
        }else if(mode==='shutdown-pending'){
          const pending=post(port,'feedback',feedback());await event('feedback_pending');child.send({command:'shutdown'});child.send({command:'release',topicKey:'feedback'});assert.equal((await pending).status,200);assert.equal((await event('stopped')).forced,false);assert.equal(await exited,0);continue;
        }else{
          const operation=mode==='feedback-timeout'?'feedback':'search',value=operation==='feedback'?feedback():{query:'held compiled search'};
          const pending=post(port,operation,value);await event(operation==='feedback'?'feedback_pending':'embedding_pending');const result=await pending;assert.equal(result.status,504);assert.equal(result.body.error.code,operation+'_timeout');assert.equal(result.headers['access-control-allow-origin'],FRONTEND);
          assert.ok((await command('snapshot')).pendingWork>0);await command('release',{topicKey:operation==='feedback'?'feedback':'held compiled search'});const settled=await command('drain');assert.equal(settled.pendingWork,0);assert.equal(settled.unexpectedRequests,0);assert.equal(settled.ledger.length+settled.usage.length,0);
          if(operation==='feedback'){assert.equal(settled.feedback.length,1);assert.equal((await post(port,'feedback',value)).status,200);assert.equal((await command('snapshot')).feedback.length,1);}else assert.equal(settled.searchCalls,0);
        }
        child.send({command:'shutdown'});assert.equal((await event('stopped')).forced,false);assert.equal(await exited,0);assert.equal(stderr,'');assert.doesNotMatch(stdout,/synthetic-service-key|Bearer|SYNTHETIC_COMPILED_QUERY/);
      }finally{revoke();if(child.exitCode===null){child.kill('SIGKILL');await exited;}}
    }
  }finally{await rm(directory,{recursive:true,force:true});}
});

test('Synthetic supporting HTTP timing/call-count reference; no external latency claim', () => fixture(async f => {
  const {performance}=await import('node:perf_hooks');const {writeFile}=await import('node:fs/promises');const measurements:any[]=[];
  for(const operation of ['feedback','interaction','search'] as const){
    const times:number[]=[],counts:number[]=[],embeddings:number[]=[];let coldMs=0;
    for(let index=0;index<21;index++){
      const before=f.h.calls.length,embedding=f.embeddingCalls.length,started=performance.now();
      const value=operation==='feedback'?feedback():operation==='interaction'?interaction():{query:'synthetic benchmark'};
      assert.equal((await post(f.port,operation,value)).status,200);const duration=performance.now()-started;
      if(index===0)coldMs=duration;else{times.push(duration);counts.push(f.h.calls.length-before);embeddings.push(f.embeddingCalls.length-embedding);}
    }
    times.sort((a,b)=>a-b);measurements.push({operation,samples:times.length,p50Ms:times[Math.ceil(times.length*.5)-1],p90Ms:times[Math.ceil(times.length*.9)-1],p95Ms:times[Math.ceil(times.length*.95)-1],firstRequestMs:coldMs,warmDatabaseHttpCalls:[...new Set(counts)],warmEmbeddingCalls:[...new Set(embeddings)],remoteAuthCalls:0});
  }
  await f.backend.application.drain();await writeFile('/tmp/becquerel-task4e4-performance.json',JSON.stringify({environment:'Actual loopback HTTP, injected verifier, synthetic Supabase/provider transports; external latency unmeasured',measurements},null,2)+'\n');
}));

test('Search preserves RPC order and exact metadata even when a later row has a higher score', () => fixture(async f => {
  const second='00000000-0000-4000-8000-000000000011';f.h.tables.radiographics_articles.push({id:second,abstract:'Second synthetic abstract'});
  f.h.rpc=async name=>{assert.equal(name,'search_radiographics_articles');return [SEARCH_ROW,{...SEARCH_ROW,article_id:second,title:'Second article',publication_date:'2022-02-02',rsna_url:'https://example.invalid/second',summary:'Second summary',relevance_score:1}];};
  const input={query:'ordered synthetic query'},legacy=await f.h.call('radiographics/search',input),node=await post(f.port,'search',input);
  assert.deepEqual(node.body,await legacy.json());assert.deepEqual(node.body.results.map((row:any)=>row.id),[ARTICLE,second]);assert.equal(node.body.results[1].publicationYear,2022);assert.equal(node.body.results[1].abstractExcerpt,'Second synthetic abstract');
}));
for(const operation of Object.keys(supportingPaths) as SupportingOperation[])test('Stopped admission retains supporting POST CORS without auth or effects: '+operation,()=>fixture(async f=>{const before=f.authCalls(),effects=f.h.calls.length;f.backend.application.stopAcceptingRequests();const result=await post(f.port,operation,baseInput[operation]);assert.equal(result.status,503);assert.equal(result.body.error.code,'shutting_down');assert.equal(result.headers['access-control-allow-origin'],FRONTEND);assert.equal(f.authCalls(),before);assert.equal(f.h.calls.length,effects);assert.equal(f.embeddingCalls.length,0);const health=await request(f.port,'/health',['Origin: '+FRONTEND]);assert.equal(health.status,503);assert.equal(health.headers['access-control-allow-origin'],undefined);}));
