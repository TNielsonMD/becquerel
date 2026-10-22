import test from 'node:test';
import assert from 'node:assert/strict';
import { AuthApiError, type User } from '@supabase/supabase-js';
import { createBackend, type BackendOptions } from '../../backend/src/lifecycle';
import { ensureAuthorizedProfile } from '../../lib/auth/authorization-policy';
import { canManageSecondLookCatalog } from '../../lib/second-look/catalog';
import { canManageRadiopaedia } from '../../lib/radiopaedia/topicMapping';
import { RouteHarness, USER_A, USER_B, deferred, requireLocal } from './helpers/route-harness';
import { request, openHttp } from './backend/raw-http';
const FRONTEND = 'http://localhost:39000';
async function fixture(run: (f: { h: RouteHarness; port: number; backend: ReturnType<typeof createBackend>; authCalls: () => number }) => Promise<void>, options: BackendOptions = {}) {
  const h = new RouteHarness().install(); let authCalls = 0;
  const original = h.fetch;
  h.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.origin === 'https://eutils.ncbi.nlm.nih.gov') {
      assert.equal(url.searchParams.get('id'), '12345');
      return Response.json({ result: { '12345': { title: 'Synthetic PubMed paper', fulljournalname: 'Synthetic Journal', pubdate: '2024 Jan', articleids: [{ idtype: 'doi', value: '10.synthetic/test' }] } } });
    }
    return original(input, init);
  };
  const backend = createBackend({ ...options, resourceAllowedOrigins: [FRONTEND], authDependencies: {
    verifyToken: async token => { authCalls++; if (token === 'invalid') return { data: { user: null }, error: new AuthApiError('Synthetic invalid token', 401, 'bad_jwt') }; return { data: { user: { id: token === 'b' ? USER_B : USER_A, email: token === 'b' ? 'member1@example.invalid' : 'member0@example.invalid' } as User }, error: null }; },
    authorizeUser: ensureAuthorizedProfile, developerPermission: canManageSecondLookCatalog, mappingPermission: canManageRadiopaedia,
  } });
  const { port } = await backend.listen(), revoke = (await import('./backend/loopback-preload.mjs' as string)).allowBackendPort(port);
  try { await run({ h, port, backend, authCalls: () => authCalls }); await backend.application.drain(); }
  finally { await backend.shutdown(); revoke(); await h.close(); assert.equal(backend.application.pendingWork(), 0); }
}
async function call(port: number, collection: string, method = 'GET', body?: unknown, token = 'a', extra: string[] = []) {
  const text = body === undefined ? '' : JSON.stringify(body);
  const result = await request(port, `/api/${collection}`, ['Origin: ' + FRONTEND, ...(token ? ['Authorization: Bearer ' + token] : []), ...(text ? ['Content-Type: application/json', 'Content-Length: ' + Buffer.byteLength(text)] : []), ...extra], method, text);
  return { ...result, body: result.body as any };
}
const clean = (value: unknown) => JSON.parse(JSON.stringify(value, (key, v) => ['updated_at', 'id'].includes(key) ? undefined : v));
const cases = [
  ['saved-topics', { topicKey: 'hepatic_cirrhosis', title: 'Synthetic title', description: 'Synthetic description', iconKey: null }, { topicKey: 'hepatic_cirrhosis' }],
  ['saved-topics', { topicKey: 'cirrhosis', source: 'becqi' }, { topicKey: 'cirrhosis' }],
  ['saved-articles', { sourceType: 'radiographics', sourceId: 'catalog', title: 'Caller ignored title', summary: 'Caller ignored summary', publicationYear: 2024, url: 'https://ignored.invalid/' }, { sourceType: 'radiographics', sourceId: 'catalog' }],
  ['saved-articles', { sourceType: 'paper', sourceId: '12345' }, { sourceType: 'paper', sourceId: '12345' }],
  ['saved-articles', { sourceType: 'radiopaedia', sourceId: 'rp', title: 'Synthetic RP', summary: 'Summary', publicationYear: null, url: 'https://radiopaedia.org/articles/synthetic' }, { sourceType: 'radiopaedia', sourceId: 'rp' }],
  ['saved-articles', { sourceType: 'acr', sourceId: 'acr', title: 'Synthetic ACR', summary: null, publicationYear: 2024, url: 'https://acsearch.acr.org/docs/70546/Narrative/' }, { sourceType: 'acr', sourceId: 'acr' }],
] as const;
for (const [collection, body, key] of cases) test(`Real legacy/Node GET POST DELETE parity: ${collection} ${JSON.stringify(key)}`, { timeout: 15000 }, () => fixture(async ({ h, port }) => {
  h.tables.radiographics_articles.push({ id: 'catalog' });
  const table = collection.replaceAll('-', '_');
  const legacy = await h.call(collection, body); assert.equal(legacy.status, 200);
  const expected = clean(h.tables[table]); h.tables[table] = [];
  const node = await call(port, collection, 'POST', body); assert.equal(node.status, 200); assert.deepEqual(node.body, await legacy.json()); assert.deepEqual(clean(h.tables[table]), expected);
  assert.equal((await call(port, collection, 'POST', body)).status, 200); assert.equal(h.tables[table].length, 1);
  const getLegacy = await h.call(collection, undefined, 'GET'); assert.deepEqual((await call(port, collection)).body, await getLegacy.json());
  assert.equal((await call(port, collection, 'POST', body, 'b')).status, 200); assert.equal(h.tables[table].length, 2);
  const legacyDelete = await h.call(collection, key, 'DELETE'); assert.equal(legacyDelete.status, 200);
  const deleted = clean(h.tables[table]);
  await call(port, collection, 'POST', body); assert.equal((await call(port, collection, 'DELETE', key)).status, 200); assert.deepEqual(clean(h.tables[table]), deleted);
  assert.equal(h.tables[table][0].user_id, USER_B); assert.equal(h.providerCalls.length + h.tables.member_api_requests.length, 0);
}));
for (const collection of ['saved-topics', 'saved-articles', 'library']) test('Authentication, membership, ownership and scoped CORS: ' + collection, () => fixture(async f => {
  let result = await call(f.port, collection, 'GET', undefined, ''); assert.equal(result.status, 401);
  assert.equal(result.headers['access-control-allow-origin'], FRONTEND); assert.equal(result.headers['access-control-allow-credentials'], undefined);
  result = await call(f.port, collection, 'GET', undefined, 'invalid'); assert.equal(result.status, 401);
  f.h.tables.allowed_users[0].is_active = false; assert.equal((await call(f.port, collection)).status, 403);
  f.h.tables.allowed_users[0].is_active = true; assert.equal((await call(f.port, collection)).status, 200);
  assert.equal((await call(f.port, collection + '?user_id=' + USER_B)).status, 400);
  assert.equal((await call(f.port, collection, 'PATCH')).status, 405);
  assert.equal((await call(f.port, collection, 'GET', { userId: USER_B })).status, 400);
  const before = f.authCalls();
  const preflight = await request(f.port, '/api/' + collection, ['Origin: ' + FRONTEND, 'Access-Control-Request-Method: ' + (collection === 'library' ? 'GET' : 'DELETE'), 'Access-Control-Request-Headers: authorization,content-type'], 'OPTIONS');
  assert.equal(preflight.status, 204); assert.equal(f.authCalls(), before);
  assert.equal((await request(f.port, '/api/' + collection, ['Origin: https://unapproved.invalid'], 'GET')).status, 403); assert.equal(f.authCalls(), before);
  assert.equal((await request(f.port, '/api/' + collection, ['Origin: ' + FRONTEND, 'Access-Control-Request-Method: PUT', 'Access-Control-Request-Headers: authorization'], 'OPTIONS')).status, 400);
}));
for (const [collection, body] of cases) test('Strict validation never accepts caller identity or unknown fields: ' + JSON.stringify(body), () => fixture(async f => {
  for (const extra of [{ userId: USER_B }, { user_id: USER_B }, { role: 'developer' }, { report: 'SYNTHETIC_FORBIDDEN_FIELD' }]) assert.equal((await call(f.port, collection, 'POST', { ...body, ...extra })).status, 400);
  assert.equal(f.h.tables.saved_topics.length + f.h.tables.saved_articles.length, 0);
}));
test('Validation bounds, missing canonical/catalog/PMID and write failures are safe', () => fixture(async f => {
  for (const [collection, body] of [['saved-topics', {}], ['saved-topics', { topicKey: 'x'.repeat(121) }], ['saved-topics', { topicKey: 'not_cached_synthetic', source: 'becqi' }], ['saved-articles', { sourceType: 'radiographics', sourceId: 'missing' }], ['saved-articles', { sourceType: 'paper', sourceId: 'https://attacker.invalid/' }]]) assert.equal((await call(f.port, collection as string, 'POST', body)).status, 400, JSON.stringify(body));
  assert.equal((await request(f.port, '/api/saved-topics', ['Origin: ' + FRONTEND, 'Authorization: Bearer a', 'Content-Length: 33000'], 'POST')).status, 413);
  f.h.failures.add('saved_topics'); assert.equal((await call(f.port, 'saved-topics')).status, 500); assert.equal((await call(f.port, 'saved-topics', 'POST', cases[0][1])).status, 400);
  assert.equal((await call(f.port, 'library')).status, 500);
}));
test('Full library projects ordered owner-scoped rows, catalog relation and paper metadata, and fails atomically', () => fixture(async f => {
  const topic = { id: 't', user_id: USER_A, topic_key: 'cirrhosis', title: 'Synthetic', description: 'Description', icon_key: null, source: 'learn', saved_at: '2026-01-01' };
  const article = { id: 'a', user_id: USER_A, source_type: 'radiographics', source_id: 'catalog', external_title: null, external_summary: null, external_publication_year: null, external_url: null, external_doi: null, external_journal: null, created_at: '2026-01-01', radiographics_articles: { id: 'catalog', title: 'Catalog title', generated_summary: 'Catalog summary', publication_year: 2024, rsna_url: 'https://pubs.rsna.org/synthetic' } };
  f.h.tables.saved_topics.push(topic, { ...topic, id: 'other', user_id: USER_B }); f.h.tables.saved_articles.push(article);
  const result = await call(f.port, 'library'); assert.equal(result.status, 200); assert.equal(result.body.topics.length, 1); assert.equal(result.body.articles[0].radiographics_articles.title, 'Catalog title');
  const reads = f.h.calls.filter(c => /saved_/.test(c.table)); assert.equal(reads.length, 2);
  for (const read of reads) { assert.match(read.query, /user_id=eq\./); assert.match(decodeURIComponent(read.query), /order=(saved_at|created_at)\.desc/); }
  f.h.failures.add('saved_articles'); const failed = await call(f.port, 'library'); assert.equal(failed.status, 500); assert.equal('topics' in failed.body, false);
}));
test('Deadline observes non-cooperative read and prevents the dependent catalog mutation', { timeout: 15000 }, () => fixture(async f => {
  const entered = deferred(), release = deferred(), original = f.h.fetch;
  f.h.fetch = async (input, init) => { const url = new URL(input instanceof Request ? input.url : String(input)); if (url.pathname.endsWith('/radiographics_articles')) { entered.resolve(); await release.promise; } return original(input, init); };
  f.h.tables.radiographics_articles.push({ id: 'catalog' });
  const pending = call(f.port, 'saved-articles', 'POST', { sourceType: 'radiographics', sourceId: 'catalog' });
  try { await entered.promise; const result = await pending; assert.equal(result.status, 504); assert.equal(result.body.error.code, 'resource_timeout'); assert.ok(f.backend.application.pendingWork() > 0); }
  finally { release.resolve(); await pending; await f.backend.application.drain(); }
  assert.equal(f.h.tables.saved_articles.length, 0);
}, { resourceDeadlineMs: 40 }));
test('Disconnect during lookup stops new writes; concurrent other user completes', { timeout: 15000 }, () => fixture(async f => {
  const entered = deferred(), release = deferred(), original = f.h.fetch;
  f.h.fetch = async (input, init) => { const url = new URL(input instanceof Request ? input.url : String(input)); if (url.pathname.endsWith('/radiographics_articles')) { entered.resolve(); await release.promise; } return original(input, init); };
  f.h.tables.radiographics_articles.push({ id: 'catalog' });
  const text = JSON.stringify({ sourceType: 'radiographics', sourceId: 'catalog' });
  const client = openHttp(f.port, `POST /api/saved-articles HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer a\r\nContent-Length: ${Buffer.byteLength(text)}\r\n\r\n${text}`);
  const closed = new Promise<void>(resolve => client.socket.once('close', resolve));
  void client.response.catch(() => {});
  try { await entered.promise; client.socket.destroy(); assert.equal((await call(f.port, 'saved-topics', 'POST', cases[0][1], 'b')).status, 200); }
  finally { await closed; release.resolve(); await f.backend.application.drain(); }
  assert.equal(f.h.tables.saved_articles.length, 0); assert.equal(f.h.tables.saved_topics[0].user_id, USER_B);
}));

test('Compiled saved-resource HTTP artifact runs outside repository with real bearer verification and no Next runtime', { timeout: 30000 }, async () => {
  const { spawn, spawnSync } = await import('node:child_process');
  const { mkdtemp, cp, rm } = await import('node:fs/promises');
  const { resolve, join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const build = spawnSync(process.execPath, ['backend/build.mjs'], { encoding: 'utf8', timeout: 15000 }); assert.equal(build.status, 0, build.stderr);
  const directory = await mkdtemp(join(tmpdir(), 'becquerel-compiled-library-')); await cp('backend/dist', directory, { recursive: true });
  const child = spawn(process.execPath, ['--conditions=react-server', '--import', resolve('tests/migration/helpers/offline-preload.mjs'), resolve('tests/migration/backend/compiled-learn-fixture.cjs'), join(directory, 'backend.cjs')], { cwd: directory, env: { PATH: process.env.PATH, NODE_ENV: 'production' }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  const events: any[] = [], listeners = new Set<() => void>(); let stderr = '';
  child.stderr!.on('data', chunk => { stderr += chunk; }); child.stdout!.on('data', () => {});
  child.on('message', value => { events.push(value); for (const listener of [...listeners]) listener(); });
  const exited = new Promise<number | null>(resolveExit => child.once('exit', resolveExit));
  function event(name: string, id?: number) { return new Promise<any>((resolveEvent, reject) => {
    const timer = setTimeout(() => { listeners.delete(check); reject(new Error('Compiled fixture event timeout: ' + name)); }, 5000);
    const check = () => { const result = events.find(value => value.event === name && (id === undefined || value.id === id)); if (result) { listeners.delete(check); clearTimeout(timer); resolveEvent(result); } }; listeners.add(check); check();
  }); }
  let revoke = () => {};
  try {
    const { port } = await event('ready'); revoke = (await import('./backend/loopback-preload.mjs' as string)).allowBackendPort(port);
    assert.equal((await request(port)).status, 200); assert.equal((await request(port, '/auth/me', ['Authorization: Bearer a'])).status, 200);
    assert.equal((await call(port, 'saved-topics', 'POST', cases[0][1])).status, 200);
    assert.equal((await call(port, 'saved-articles', 'POST', cases[4][1])).status, 200);
    assert.equal((await call(port, 'library')).body.topics[0].topic_key, 'cirrhosis'); assert.equal((await call(port, 'library')).body.articles.length, 1);
    assert.deepEqual((await call(port, 'library', 'GET', undefined, 'b')).body, { topics: [], articles: [] });
    assert.equal((await call(port, 'saved-topics', 'GET', undefined, '')).status, 401);
    assert.equal((await call(port, 'saved-topics', 'DELETE', cases[0][2])).status, 200); assert.deepEqual((await call(port, 'saved-topics')).body.topicKeys, []);
    child.send({ command: 'deactivate', id: 1 }); await event('reply', 1); assert.equal((await call(port, 'library')).status, 403);
    child.send({ command: 'drain', id: 2 }); const state = await event('reply', 2); assert.equal(state.pendingWork, 0); assert.equal(state.unexpectedRequests, 0); assert.equal(state.modelCalls, 0); assert.equal(state.ledger.length, 0);
    child.send({ command: 'shutdown' }); assert.equal((await event('stopped')).forced, false); assert.equal(await exited, 0); assert.equal(stderr, '');
  } finally { revoke(); if (child.exitCode === null) { child.kill('SIGKILL'); await exited; } await rm(directory, { recursive: true, force: true }); }
});

test('An accepted write can commit after timeout; it remains observed, owned and retry-idempotent', { timeout: 15000 }, () => fixture(async f => {
  const entered = deferred(), release = deferred(), original = f.h.fetch;
  f.h.fetch = async (input, init) => {
    const req = new Request(input, init);
    if (req.url.includes('/rest/v1/saved_topics') && req.method === 'POST') { entered.resolve(); await release.promise; }
    return original(req);
  };
  const pending = call(f.port, 'saved-topics', 'POST', cases[0][1]);
  try { await entered.promise; assert.equal((await pending).status, 504); assert.ok(f.backend.application.pendingWork() > 0); }
  finally { release.resolve(); await pending; await f.backend.application.drain(); }
  assert.equal(f.h.tables.saved_topics.length, 1); assert.equal(f.h.tables.saved_topics[0].user_id, USER_A);
  assert.equal((await call(f.port, 'saved-topics', 'POST', cases[0][1])).status, 200); assert.equal(f.h.tables.saved_topics.length, 1);
  assert.equal(f.h.tables.member_api_requests.length + f.h.tables.member_model_usage.length, 0);
}, { resourceDeadlineMs: 40 }));

test('Shutdown remains bounded while a non-cooperative saved-resource read is pending', { timeout: 15000 }, () => fixture(async f => {
  const entered = deferred(), release = deferred(), original = f.h.fetch;
  f.h.fetch = async (input, init) => { const req = new Request(input, init); if (req.url.includes('/rest/v1/saved_topics')) { entered.resolve(); await release.promise; } return original(req); };
  const pending = call(f.port, 'saved-topics').catch(() => null);
  try { await entered.promise; const result = await f.backend.shutdown(); assert.equal(result.forced, true); assert.ok(f.backend.application.pendingWork() > 0); }
  finally { release.resolve(); await pending; await f.backend.application.drain(); }
}, { shutdownGraceMs: 30 }));

test('Unsupported encoding, invalid preflight headers and unknown paths cause no resource/model effects', () => fixture(async f => {
  assert.equal((await call(f.port, 'saved-topics', 'POST', {}, 'a', ['Content-Encoding: gzip'])).status, 415);
  assert.equal((await call(f.port, 'not-implemented')).status, 404);
  const before = f.authCalls();
  for (const headers of ['authorization,x-custom', 'authorization,authorization', 'content-type']) assert.equal((await request(f.port, '/api/saved-topics', ['Origin: ' + FRONTEND, 'Access-Control-Request-Method: POST', 'Access-Control-Request-Headers: ' + headers], 'OPTIONS')).status, 400);
  assert.equal(f.authCalls(), before); assert.equal(f.h.tables.saved_topics.length + f.h.providerCalls.length, 0);
}));
