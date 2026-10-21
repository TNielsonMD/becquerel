import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { cp, mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { connect } from 'node:net';
import { AuthApiError, AuthRetryableFetchError, type User, type UserResponse } from '@supabase/supabase-js';
import { createBackend, parseHost, parsePort, type BackendOptions } from '../../backend/src/lifecycle';
import { ensureAuthorizedProfile } from '../../lib/auth/authorization-policy';
import { canManageSecondLookCatalog } from '../../lib/second-look/catalog';
import { canManageRadiopaedia } from '../../lib/radiopaedia/topicMapping';
import { RouteHarness, deferred, USER_A, USER_B, requireLocal } from './helpers/route-harness';
import { request, openHttp } from './backend/raw-http';

const guardModule = './backend/loopback-preload.mjs';
async function allowBackendPort(port: number): Promise<() => void> { return (await import(guardModule)).allowBackendPort(port); }
const deadline = { timeout: 15000 };
async function within<T>(promise: Promise<T>, milliseconds = 5000): Promise<T> {
  let timer!: ReturnType<typeof setTimeout>;
  try { return await Promise.race([promise, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Test synchronization deadline exceeded.')), milliseconds); })]); }
  finally { clearTimeout(timer); }
}
function dependencies(h: RouteHarness): NonNullable<BackendOptions['authDependencies']> {
  return {
    verifyToken: async token => ({ data: { user: { id: token === 'b' ? USER_B : USER_A, email: token === 'b' ? 'member1@example.invalid' : 'member0@example.invalid' } as User }, error: null }),
    authorizeUser: ensureAuthorizedProfile,
    developerPermission: canManageSecondLookCatalog,
    mappingPermission: canManageRadiopaedia,
  };
}
async function fixture(run: (value: { h: RouteHarness; backend: ReturnType<typeof createBackend>; port: number; deps: NonNullable<BackendOptions['authDependencies']>; events: unknown[] }) => Promise<void>, options: BackendOptions = {}) {
  const h = new RouteHarness().install();
  const deps = dependencies(h); const events: unknown[] = [];
  const backend = createBackend({ ...options, authDependencies: deps, diagnostic: event => events.push(event) });
  let revoke = () => {};
  try {
    const { port } = await backend.listen(); revoke = await allowBackendPort(port);
    await run({ h, backend, port, deps, events });
  } finally {
    const result = await backend.shutdown();
    revoke();
    assert.equal(result.forced, false, 'Test must finish all work before cleanup.');
    await h.close();
  }
}
function safe(result: Awaited<ReturnType<typeof request>>, status: number) {
  assert.equal(result.status, status);
  assert.match(result.headers['content-type'], /^application\/json/);
  assert.equal(result.headers['cache-control'], 'no-store');
  assert.doesNotMatch(result.text, /secret-token|provider-private|SQL|service-role|stack|member0@example/);
}

test('Backend port, host and lifecycle configuration fail closed', () => {
  assert.equal(parsePort(undefined), 3001); assert.equal(parsePort('0'), 0); assert.equal(parsePort('65535'), 65535);
  for (const port of ['', '-1', '65536', '1.5', '01', ' 3001', '3001x']) assert.throws(() => parsePort(port), /Invalid port/);
  assert.equal(parseHost(undefined), '127.0.0.1'); assert.equal(parseHost('0.0.0.0'), '0.0.0.0');
  assert.throws(() => parseHost('external.invalid'), /Invalid host/);
  for (const value of [0, -1, Infinity, NaN, 2 ** 32]) assert.throws(() => createBackend({ authenticationDeadlineMs: value }), /Invalid/);
  assert.throws(() => createBackend({ headersTimeoutMs: 40000 }), /Headers timeout/);
});
test('Actual HTTP health is nonclinical liveness and never calls authentication or database', deadline, () => fixture(async ({ backend, port, deps, h }) => {
  deps.verifyToken = async () => { assert.fail('Health cannot verify'); };
  const response = await request(port);
  safe(response, 200); assert.deepEqual(response.body, { status: 'ok' }); assert.equal(h.calls.length, 0);
  assert.equal(backend.server.address() && (backend.server.address() as any).address, '127.0.0.1');
  assert.equal(backend.server.headersTimeout, 10000); assert.equal(backend.server.requestTimeout, 30000);
}));
test('HTTP /auth/me invokes real bearer/shared membership policy and returns only verified minimal identity', deadline, () => fixture(async ({ port, h }) => {
  h.tables.allowed_users[0].can_manage_second_look_catalog = true;
  const response = await request(port, '/auth/me?userId=' + USER_B, ['Authorization: Bearer a', 'X-User-Id: ' + USER_B, 'X-Role: administrator']);
  safe(response, 200);
  assert.deepEqual(response.body, { userId: USER_A, approvedMember: true, permissions: { canManageSecondLookCatalog: true, canManageRadiopaedia: false } });
  assert.equal(h.tables.profiles[0].user_id, USER_A); assert.equal(h.tables.profiles.length, 1);
  assert.doesNotMatch(response.text, /authUser|preferences|email|profile|metadata|token/i);
}));
test('Raw duplicate/case-varied/conflicting/ambiguous credentials reject before verifier', deadline, () => fixture(async ({ port, h, deps }) => {
  let verified = 0; deps.verifyToken = async () => { verified++; throw new Error('Must not verify'); };
  for (const headers of [
    ['Authorization: Bearer a', 'Authorization: Bearer b'],
    ['authorization: Bearer a', 'AuThOrIzAtIoN: Bearer b'],
    ['Authorization: Bearer a', 'Authorization: Basic a'],
    ['Authorization: Bearer a, Bearer b'], ['Authorization: Bearer '],
    ['Authorization: Basic a'], ['Authorization: Bearer  a'],
    ['Authorization: Bearer ' + 'a'.repeat(17000)],
  ]) safe(await request(port, '/auth/me', headers), 401);
  safe(await request(port, '/health', ['Authorization: Bearer a', 'authorization: Bearer b']), 401);
  assert.equal(verified, 0); assert.equal(h.calls.length, 0);
}));
test('Missing Authorization never falls back to cookies, query credentials or claimed identity', deadline, () => fixture(async ({ port, h, deps }) => {
  deps.verifyToken = async () => { assert.fail('Missing credentials cannot verify'); };
  safe(await request(port, '/auth/me?access_token=secret-token&userId=' + USER_A, ['Cookie: access_token=secret-token']), 401);
  assert.equal(h.calls.length, 0);
}));
test('Actual HTTP maps invalid/expired tokens, missing user, Auth outages and unexpected verifier errors safely', deadline, () => fixture(async ({ port, h, deps, events }) => {
  for (const code of ['bad_jwt', 'session_not_found']) {
    deps.verifyToken = async token => { assert.equal(token, 'secret-token'); return { data: { user: null }, error: new AuthApiError('provider-private', 401, code) }; };
    safe(await request(port, '/auth/me', ['Authorization: Bearer secret-token']), 401);
  }
  deps.verifyToken = async () => ({ data: { user: null }, error: null } as unknown as UserResponse);
  safe(await request(port, '/auth/me', ['Authorization: Bearer secret-token']), 401);
  deps.verifyToken = async () => ({ data: { user: null }, error: new AuthRetryableFetchError('provider-private', 503) });
  safe(await request(port, '/auth/me', ['Authorization: Bearer secret-token']), 503);
  deps.verifyToken = async () => { throw new Error('provider-private SQL service-role'); };
  safe(await request(port, '/auth/me', ['Authorization: Bearer secret-token']), 500);
  assert.equal(h.calls.length, 0); assert.doesNotMatch(JSON.stringify(events), /provider-private|SQL|secret-token|service-role/);
}));
test('HTTP inactive/unapproved membership fails; profile/default DB failures fail; no approval from a valid token alone', deadline, () => fixture(async ({ port, h }) => {
  h.tables.allowed_users[0].is_active = false;
  safe(await request(port, '/auth/me', ['Authorization: Bearer a']), 403);
  h.tables.allowed_users[0].is_active = true;
  for (const table of ['allowed_users', 'profiles', 'user_preferences']) {
    h.failures.add(table); safe(await request(port, '/auth/me', ['Authorization: Bearer a']), 500); h.failures.delete(table);
  }
  h.tables.allowed_users = [];
  safe(await request(port, '/auth/me', ['Authorization: Bearer a']), 403);
}));
test('HTTP new contexts reflect independent permission and membership revocation', deadline, () => fixture(async ({ port, h }) => {
  const member = h.tables.allowed_users[0];
  for (const [developer, mapping] of [[false, false], [true, false], [false, true], [false, false]]) {
    member.can_manage_second_look_catalog = developer; member.can_manage_radiopaedia = mapping;
    const response = await request(port, '/auth/me', ['Authorization: Bearer a']);
    assert.deepEqual((response.body as any).permissions, { canManageSecondLookCatalog: developer, canManageRadiopaedia: mapping });
  }
  member.is_active = false; safe(await request(port, '/auth/me', ['Authorization: Bearer a']), 403);
}));
test('HTTP concurrent users remain isolated in both verification completion orders, with failures between successes', deadline, () => fixture(async ({ port, h, deps }) => {
  h.tables.allowed_users[0].can_manage_second_look_catalog = true;
  h.tables.allowed_users[1].can_manage_radiopaedia = true;
  const verify = deps.verifyToken;
  for (const order of [['b', 'a'], ['a', 'b']]) {
    const gates = { a: deferred(), b: deferred() }, arrivals = deferred(); let count = 0;
    deps.verifyToken = async token => { if (++count === 2) arrivals.resolve(); await gates[token as 'a' | 'b'].promise; return verify(token); };
    const responses = { a: request(port, '/auth/me', ['Authorization: Bearer a']), b: request(port, '/auth/me', ['Authorization: Bearer b']) };
    try {
      await arrivals.promise;
      for (const token of order as ('a' | 'b')[]) {
        gates[token].resolve();
        const response = await responses[token]; safe(response, 200);
        assert.equal((response.body as any).userId, token === 'a' ? USER_A : USER_B);
        assert.deepEqual((response.body as any).permissions, { canManageSecondLookCatalog: token === 'a', canManageRadiopaedia: token === 'b' });
      }
    } finally { gates.a.resolve(); gates.b.resolve(); await Promise.all(Object.values(responses)); }
  }
  deps.verifyToken = async () => ({ data: { user: null }, error: null } as unknown as UserResponse);
  safe(await request(port, '/auth/me', ['Authorization: Bearer a']), 401);
  deps.verifyToken = verify;
  assert.equal(((await request(port, '/auth/me', ['Authorization: Bearer b'])).body as any).userId, USER_B);
  safe(await request(port, '/auth/me'), 401);
}));
test('HTTP routing is explicit; only approved clinical endpoints and no forwarding/file serving', deadline, () => fixture(async ({ port, deps }) => {
  deps.verifyToken = async () => { assert.fail('Rejected ingress must not authorize'); };
  for (const path of [ '/review', '/impression', '/becqi', '/learn', '/.env', '/auth/me/', '/unknown', 'http://other.invalid/health']) safe(await request(port, path), 404);
  for (const path of ['/api/review', '/api/impression']) { const rejected = await request(port, path); safe(rejected, 405); assert.equal(rejected.headers.allow, 'POST'); }
  for (const path of ['/health', '/auth/me']) {
    const method = await request(port, path, [], 'POST'); safe(method, 405); assert.equal(method.headers.allow, 'GET');
    const options = await request(port, path, ['Origin: https://untrusted.invalid'], 'OPTIONS'); safe(options, 405);
    assert.equal(options.headers['access-control-allow-origin'], undefined);
    safe(await request(port, path, ['Content-Length: 4'], 'GET', 'body'), 400);
    safe(await request(port, path, ['Transfer-Encoding: chunked'], 'GET', '0\r\n\r\n'), 400);
    safe(await request(port, path, ['Expect: 100-continue', 'Content-Length: 2'], 'GET', 'xx'), 400);
  }
  safe(await request(port, '/health', ['Content-Length: 0', 'Origin: https://untrusted.invalid']), 200);
}));
test('Node parser rejects oversized headers and invalid raw HTTP with sanitized JSON', deadline, () => fixture(async ({ port }) => {
  safe(await request(port, '/auth/me', ['Authorization: Bearer ' + 'a'.repeat(25000)]), 431);
  const { response } = openHttp(port, 'GET /health HTTP/1.1\r\nHost: localhost\r\nInvalid Header\r\n\r\n');
  safe(await response, 400);
}));
test('Graceful shutdown drains in-flight auth, rejects new connections, and is idempotent', deadline, () => fixture(async ({ backend, port, deps }) => {
  const entered = deferred(), finish = deferred(), verify = deps.verifyToken;
  deps.verifyToken = async token => { entered.resolve(); await finish.promise; return verify(token); };
  const response = request(port, '/auth/me', ['Authorization: Bearer a']);
  let closing: Promise<{ forced: boolean }> | undefined;
  try {
    await entered.promise;
    closing = backend.shutdown(); assert.equal(backend.shutdown(), closing);
    const socket = connect({ host: '127.0.0.1', port });
    const rejected = once(socket, 'error');
    await rejected; socket.destroy();
    finish.resolve(); safe(await response, 200);
    assert.deepEqual(await closing, { forced: false }); assert.equal(backend.application.pendingWork(), 0);
  } finally { finish.resolve(); await response; if (closing) await closing; }
}));
test('Auth deadline returns 503 while downstream work remains tracked and is drained before teardown', deadline, () => fixture(async ({ backend, port, deps }) => {
  const finish = deferred(), verify = deps.verifyToken;
  deps.verifyToken = async token => { await finish.promise; return verify(token); };
  try {
    const response = await request(port, '/auth/me', ['Authorization: Bearer a']); safe(response, 503);
    assert.equal((response.body as any).error.code, 'authentication_timeout'); assert.ok(backend.application.pendingWork() > 0);
  } finally { finish.resolve(); await backend.application.drain(); }
}, { authenticationDeadlineMs: 25 }));
test('Client disconnect leaves no response timer and tracked auth drains without unhandled rejection', deadline, () => fixture(async ({ backend, port, deps }) => {
  const entered = deferred(), finish = deferred(), verify = deps.verifyToken;
  deps.verifyToken = async token => { entered.resolve(); await finish.promise; return verify(token); };
  const socket = connect({ host: '127.0.0.1', port });
  socket.on('error', () => {});
  socket.once('connect', () => socket.write('GET /auth/me HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer a\r\n\r\n'));
  try { await entered.promise; const closed = once(socket, 'close'); socket.destroy(); await closed; }
  finally { finish.resolve(); await backend.application.drain(); }
}));
test('Bounded forced shutdown completes even if a verifier is pending; test subsequently finishes its work', deadline, async () => {
  const h = new RouteHarness().install(); const deps = dependencies(h); const verify = deps.verifyToken;
  const entered = deferred(), finish = deferred();
  deps.verifyToken = async token => { entered.resolve(); await finish.promise; return verify(token); };
  const backend = createBackend({ authDependencies: deps, shutdownGraceMs: 25 });
  const { port } = await backend.listen(); const revoke = await allowBackendPort(port);
  const socket = connect({ host: '127.0.0.1', port });
  socket.once('connect', () => socket.write('GET /auth/me HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer a\r\n\r\n'));
  socket.on('error', () => {});
  try { await entered.promise; assert.deepEqual(await backend.shutdown(), { forced: true }); assert.equal(backend.server.listening, false); }
  finally { socket.destroy(); finish.resolve(); await backend.application.drain(); await backend.shutdown(); revoke(); await h.close(); }
});
test('An idle keep-alive HTTP connection closes cleanly on shutdown', deadline, () => fixture(async ({ backend, port }) => {
  const ready = deferred();
  const opened = openHttp(port, 'GET /health HTTP/1.1\r\nHost: localhost\r\nConnection: keep-alive\r\n\r\n');
  opened.socket.on('data', chunk => { if (chunk.toString().includes('{"status":"ok"}')) ready.resolve(); });
  try {
    await within(ready.promise); assert.deepEqual(await backend.shutdown(), { forced: false });
    safe(await opened.response, 200);
  } finally { opened.socket.destroy(); }
}));
test('Slow incomplete headers receive a bounded, sanitized Node timeout response', deadline, () => fixture(async ({ port, deps }) => {
  deps.verifyToken = async () => { assert.fail('Incomplete HTTP cannot authorize'); };
  const opened = openHttp(port, 'GET /auth/me HTTP/1.1\r\nHost: localhost\r\n');
  try { safe(await within(opened.response), 408); }
  finally { opened.socket.destroy(); }
}, { headersTimeoutMs: 25, requestTimeoutMs: 100 }));
test('Idle incomplete connections are destroyed without invoking authentication', deadline, () => fixture(async ({ port, deps }) => {
  deps.verifyToken = async () => { assert.fail('Idle socket cannot authorize'); };
  const socket = connect({ host: '127.0.0.1', port });
  try { await within(once(socket, 'close')); }
  finally { socket.destroy(); }
}, { connectionIdleTimeoutMs: 25 }));
test('Shutdown during startup or before startup never leaves a listener behind', deadline, async () => {
  const backend = createBackend();
  const listening = backend.listen(); const closing = backend.shutdown();
  await within(listening); assert.deepEqual(await within(closing), { forced: false });
  assert.equal(backend.server.listening, false);
  await assert.rejects(backend.listen(), /already started or stopped/);
  const neverStarted = createBackend();
  assert.deepEqual(await neverStarted.shutdown(), { forced: false });
  await assert.rejects(neverStarted.listen(), /already started or stopped/);
});
test('Backend loopback test guard still fails closed for fetch, HTTPS, unregistered loopback and external TCP', () => {
  for (const expression of [
    'await fetch("https://external.invalid").catch(()=>{})',
    'try {(await import("node:net")).connect({host:"127.0.0.1",port:9})} catch {}',
    'try {(await import("node:net")).connect({host:"external.invalid",port:443})} catch {}',
    'try {(await import("node:https")).get("https://external.invalid")} catch {}',
  ]) {
    const result = spawnSync(process.execPath, ['--import', resolve('tests/migration/backend/loopback-preload.mjs'), '--input-type=module', '-e', expression], { env: { PATH: process.env.PATH, NODE_ENV: 'test' }, encoding: 'utf8', timeout: 3000 });
    assert.equal(result.status, 1); assert.match(result.stderr, /blocked 1 network attempt/);
  }
});

// A separate copied artifact, outside the source tree, with only its bundled code
// and the real server-only package. No Next installation or TypeScript loader.
test('Reproducible compiled artifact starts independently; real CLI and controlled composition pass HTTP smoke twice', { timeout: 30000 }, async () => {
  const build = spawnSync(process.execPath, ['backend/build.mjs'], { env: { PATH: process.env.PATH, NODE_ENV: 'test' }, encoding: 'utf8', timeout: 15000 });
  assert.equal(build.status, 0, build.stderr);
  const before = createHash('sha256').update(await readFile('backend/dist/server.cjs')).digest('hex');
  const again = spawnSync(process.execPath, ['backend/build.mjs'], { env: { PATH: process.env.PATH, NODE_ENV: 'test' }, encoding: 'utf8', timeout: 15000 });
  assert.equal(again.status, 0, again.stderr);
  assert.equal(createHash('sha256').update(await readFile('backend/dist/server.cjs')).digest('hex'), before);
  const meta = JSON.parse(await readFile('backend/dist/build-meta.json', 'utf8'));
  assert.ok(!Object.keys(meta.inputs).some(path => /node_modules\/(next|react|react-dom)\//.test(path)));
  assert.ok(Object.keys(meta.inputs).some(path => /lib\/impression\/service\.ts$/.test(path)));
  assert.ok(Object.keys(meta.inputs).some(path => /node_modules\/openai\//.test(path)));
  const directory = await mkdtemp(join(tmpdir(), 'becquerel-compiled-'));
  await cp('backend/dist', directory, { recursive: true });
  try {
    for (const signal of ['SIGTERM', 'SIGINT'] as const) {
      for (const controlled of [false, true]) {
        const args = ['--conditions=react-server', '--import', resolve('tests/migration/helpers/offline-preload.mjs'), ...(controlled ? [resolve('tests/migration/backend/compiled-fixture.cjs'), join(directory, 'backend.cjs')] : [join(directory, 'server.cjs')])];
        const child = spawn(process.execPath, args, { cwd: directory, env: { PATH: process.env.PATH, NODE_ENV: 'production', PORT: '0', HOST: '127.0.0.1' }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
        let stderr = '', stdout = ''; child.stderr!.on('data', chunk => { stderr += chunk; });
        const ready = deferred<number>();
        child.stdout!.on('data', chunk => {
          stdout += chunk;
          const match = stdout.match(/\{"event":"listening","port":(\d+)\}/);
          if (match) ready.resolve(Number(match[1]));
        });
        const exited = once(child, 'exit');
        const earlyExit = exited.then(() => { throw new Error('Compiled child exited before readiness: ' + stderr); });
        let revoke = () => {};
        try {
          const port = await within(Promise.race([ready.promise, earlyExit])); revoke = await allowBackendPort(port);
          safe(await request(port), 200);
          safe(await request(port, '/auth/me'), 401);
          const response = await request(port, '/auth/me', ['Authorization: Bearer ' + (controlled ? 'synthetic-compiled-token' : 'secret-token')]);
          safe(response, controlled ? 200 : 500);
          if (controlled) assert.deepEqual(response.body, { userId: 'synthetic-compiled-user', approvedMember: true, permissions: { canManageSecondLookCatalog: true, canManageRadiopaedia: false } });
          const body = JSON.stringify({ report: 'SYNTHETIC compiled CT abdomen and pelvis. No acute abnormality.' });
          const clinical = await request(port, '/api/impression', ['Content-Type: application/json', 'Content-Length: ' + Buffer.byteLength(body), ...(controlled ? ['Authorization: Bearer synthetic-compiled-token'] : [])], 'POST', body);
          assert.equal(clinical.status, controlled ? 200 : 401);
          if (controlled) {
            assert.deepEqual(clinical.body, { impression: ['Synthetic compiled impression.'], reconciliationAlerts: [] });
            assert.equal(clinical.headers['cache-control'], 'no-store, max-age=0');
            const reviewBody = JSON.stringify({ report: 'SYNTHETIC compiled CT abdomen. A renal mass is described.', options: { secondLook: true, majorEditsOnly: true } });
            const reviewed = await request(port, '/api/review', ['Authorization: Bearer synthetic-compiled-token', 'Content-Length: ' + Buffer.byteLength(reviewBody)], 'POST', reviewBody);
            assert.equal(reviewed.status, 200); assert.deepEqual((reviewed.body as any).impression, ['Synthetic compiled review.']);
            assert.equal((reviewed.body as any).secondLook.length, 1); assert.equal((reviewed.body as any).secondLook[0].utilityState, 'unrated');
            assert.match((reviewed.body as any).secondLook[0].feedbackId, /^[0-9a-f-]{36}$/);

          }
          child.kill(signal);
          const [code] = await within(exited); assert.equal(code, 0, stderr);
          assert.equal(stderr, ''); assert.doesNotMatch(stdout, /secret-token|sensitive@example|service-role|SQL/);
        } finally {
          revoke(); if (child.exitCode === null) { child.kill('SIGKILL'); await exited; }
          // earlyExit deliberately rejects when the child later exits; observe it.
          await earlyExit.catch(() => {});
        }
      }
    }
    const invalid = spawnSync(process.execPath, ['--conditions=react-server', join(directory, 'server.cjs')], { cwd: directory, env: { PATH: process.env.PATH, NODE_ENV: 'production', PORT: 'not-a-port' }, encoding: 'utf8', timeout: 3000 });
    assert.equal(invalid.status, 1); assert.match(invalid.stdout, /startup_failed/); assert.doesNotMatch(invalid.stdout + invalid.stderr, /not-a-port|stack|Error:/);
    const unconditioned = spawnSync(process.execPath, [join(directory, 'server.cjs')], { cwd: directory, env: { PATH: process.env.PATH, NODE_ENV: 'test' }, encoding: 'utf8', timeout: 3000 });
    assert.notEqual(unconditioned.status, 0, 'Real server-only marker must remain active without the documented condition.');
  } finally { await rm(directory, { recursive: true, force: true }); }
});

// Task 4A.1: retain all original HTTP/lifecycle cases above and add cooperative
// cancellation plus deliberately non-cooperative completion coverage.
function pendingUntilAbort(signal: AbortSignal, entered: ReturnType<typeof deferred<void>>) {
  return new Promise<never>((_, reject) => {
    const abort = () => reject(new DOMException('Synthetic abort', 'AbortError'));
    if (signal.aborted) abort(); else signal.addEventListener('abort', abort, { once: true });
    entered.resolve();
  });
}
test('HTTP authentication finishing before deadline leaves its signal active and returns the verified caller', deadline, () => fixture(async ({ port, deps, backend }) => {
  const verify = deps.verifyToken; let signal: AbortSignal | undefined;
  deps.verifyToken = async (token, value) => { signal = value; assert.ok(value); return verify(token, value); };
  safe(await request(port, '/auth/me', ['Authorization: Bearer a']), 200);
  await backend.application.drain(); assert.equal(signal?.aborted, false); assert.equal(backend.application.pendingWork(), 0);
}));
test('HTTP auth deadline aborts the actual Supabase Auth transport and starts no membership/provisioning', deadline, () => fixture(async ({ port, deps, backend, h }) => {
  const keys = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY']; const old = keys.map(key => process.env[key]);
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://migration-db.invalid'; process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'synthetic-public-key';
  deps.verifyToken = requireLocal('./lib/auth/bearer-user.ts').verifySupabaseAccessToken;
  const entered = deferred(); let signal: AbortSignal | undefined;
  globalThis.fetch = async (input, init) => {
    assert.equal(String(input), 'https://migration-db.invalid/auth/v1/user');
    signal = init?.signal as AbortSignal; assert.ok(signal); return pendingUntilAbort(signal, entered);
  };
  const response = request(port, '/auth/me', ['Authorization: Bearer a']);
  try {
    await within(entered.promise); const result = await response; safe(result, 503);
    assert.equal((result.body as any).error.code, 'authentication_timeout');
    await backend.application.drain(); assert.equal(signal?.aborted, true); assert.equal(h.calls.length, 0);
  } finally {
    await response; await backend.application.drain();
    keys.forEach((key, i) => { if (old[i] === undefined) delete process.env[key]; else process.env[key] = old[i]; });
  }
}, { authenticationDeadlineMs: 50 }));
test('Client disconnect aborts authentication and drains without starting membership', deadline, () => fixture(async ({ backend, port, deps, h }) => {
  const entered = deferred(); let signal: AbortSignal | undefined;
  deps.verifyToken = async (_, value) => { signal = value; assert.ok(value); return pendingUntilAbort(value, entered); };
  const socket = connect({ host: '127.0.0.1', port });
  socket.on('error', () => {});
  socket.once('connect', () => socket.write('GET /auth/me HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer a\r\n\r\n'));
  try { await within(entered.promise); const closed = once(socket, 'close'); socket.destroy(); await within(closed); await within(backend.application.drain()); }
  finally { socket.destroy(); await within(backend.application.drain()); }
  assert.equal(signal?.aborted, true); assert.equal(h.calls.length, 0); assert.equal(backend.application.pendingWork(), 0);
}));
test('After an HTTP timeout, a non-cooperative completed profile write is preserved but later provisioning stops', deadline, () => fixture(async ({ backend, port, h }) => {
  const entered = deferred(), finish = deferred();
  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init); const result = await h.fetch(request);
    if (new URL(request.url).pathname.endsWith('/profiles') && request.method === 'POST') { entered.resolve(); await finish.promise; }
    return result;
  };
  const response = request(port, '/auth/me', ['Authorization: Bearer a']);
  try {
    await within(entered.promise); safe(await response, 503);
    assert.equal(h.tables.profiles.length, 1); assert.equal(h.tables.user_preferences.length, 0);
    assert.ok(backend.application.pendingWork() > 0, 'Non-cooperative operation must remain tracked, not abandoned.');
  } finally { finish.resolve(); await response; await within(backend.application.drain()); }
  assert.equal(h.tables.profiles.length, 1); assert.equal(h.tables.user_preferences.length, 0); assert.equal(h.calls.length, 3);
}, { authenticationDeadlineMs: 50 }));
test('Concurrent HTTP cancellation never cancels or substitutes a successful second identity, in either completion order', deadline, async () => {
  for (const cancelFirst of [true, false]) await fixture(async ({ port, deps, backend, h }) => {
    const entered = deferred(); const verify = deps.verifyToken; let cancelledSignal: AbortSignal | undefined, successfulSignal: AbortSignal | undefined;
    deps.verifyToken = async (token, signal) => {
      assert.ok(signal);
      if (token === 'a') { cancelledSignal = signal; return pendingUntilAbort(signal, entered); }
      successfulSignal = signal; return verify(token, signal);
    };
    const socket = connect({ host: '127.0.0.1', port }); socket.on('error', () => {});
    socket.once('connect', () => socket.write('GET /auth/me HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer a\r\n\r\n'));
    try {
      await within(entered.promise);
      const result = request(port, '/auth/me', ['Authorization: Bearer b']);
      if (cancelFirst) socket.destroy();
      const success = await result; safe(success, 200); assert.equal((success.body as any).userId, USER_B);
      socket.destroy(); await within(backend.application.drain());
      assert.equal(cancelledSignal?.aborted, true); assert.equal(successfulSignal?.aborted, false);
      assert.deepEqual(h.tables.profiles.map(row => row.user_id), [USER_B]);
    } finally { socket.destroy(); await within(backend.application.drain()); }
  });
});
test('Graceful shutdown lets the auth deadline cancel pending transport and finishes without forced exit', deadline, () => fixture(async ({ port, deps, backend, h }) => {
  const entered = deferred();
  deps.verifyToken = async (_, signal) => { assert.ok(signal); return pendingUntilAbort(signal, entered); };
  const response = request(port, '/auth/me', ['Authorization: Bearer a']);
  await within(entered.promise); const closing = backend.shutdown();
  safe(await response, 503); assert.deepEqual(await within(closing), { forced: false });
  assert.equal(backend.application.pendingWork(), 0); assert.equal(h.calls.length, 0);
}, { authenticationDeadlineMs: 50, shutdownGraceMs: 2000 }));
test('Forced shutdown aborts cooperative authentication and retains bounded/idempotent lifecycle behavior', deadline, async () => {
  const h = new RouteHarness().install(), deps = dependencies(h), entered = deferred(); let signal: AbortSignal | undefined;
  deps.verifyToken = async (_, value) => { signal = value; assert.ok(value); return pendingUntilAbort(value, entered); };
  const backend = createBackend({ authDependencies: deps, shutdownGraceMs: 25 });
  const { port } = await backend.listen(); const revoke = await allowBackendPort(port);
  const socket = connect({ host: '127.0.0.1', port }); socket.on('error', () => {});
  socket.once('connect', () => socket.write('GET /auth/me HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer a\r\n\r\n'));
  try {
    await within(entered.promise); const closing = backend.shutdown(); assert.equal(backend.shutdown(), closing);
    assert.deepEqual(await within(closing), { forced: true }); await within(backend.application.drain());
    assert.equal(signal?.aborted, true); assert.equal(h.calls.length, 0); assert.equal(backend.application.pendingWork(), 0);
  } finally { socket.destroy(); await backend.shutdown(); await within(backend.application.drain()); revoke(); await h.close(); }
});

for (const feature of ['impression', 'review']) test('Compiled real OpenAI SDK cancels its intercepted fetch after clinical client disconnect: ' + feature, { timeout: 15000 }, async () => {
  const build = spawnSync(process.execPath, ['backend/build.mjs'], { env: { PATH: process.env.PATH, NODE_ENV: 'test' }, encoding: 'utf8', timeout: 10000 });
  assert.equal(build.status, 0, build.stderr);
  const directory = await mkdtemp(join(tmpdir(), 'becquerel-compiled-abort-')); await cp('backend/dist', directory, { recursive: true });
  const child = spawn(process.execPath, ['--conditions=react-server', '--import', resolve('tests/migration/helpers/offline-preload.mjs'), resolve('tests/migration/backend/compiled-fixture.cjs'), join(directory, 'backend.cjs'), 'cancel-provider'], { cwd: directory, env: { PATH: process.env.PATH, NODE_ENV: 'production' }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  const ready = deferred<number>(), provider = deferred(), cancelled = deferred();
  let stderr = ''; child.stderr!.on('data', chunk => { stderr += chunk; });
  child.on('message', (event: any) => { if (event.event === 'ready') ready.resolve(event.port); if (event.event === 'provider_pending') provider.resolve(); if (event.event === 'provider_cancelled') cancelled.resolve(); });
  const exited = once(child, 'exit'); let revoke = () => {};
  try {
    const port = await within(ready.promise); revoke = await allowBackendPort(port);
    const body = JSON.stringify({ report: 'SYNTHETIC compiled cancellation. No patient information.', ...(feature === 'review' ? { options: { secondLook: true, majorEditsOnly: true } } : {}) });
    const conn = openHttp(port, `POST /api/${feature} HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer synthetic-compiled-token\r\nContent-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
    const observed = conn.response.catch(() => {});
    await within(provider.promise); conn.socket.destroy(new Error('Synthetic client disconnect')); await observed;
    await within(cancelled.promise); child.kill('SIGTERM'); const [code] = await within(exited);
    assert.equal(code, 0, stderr); assert.equal(stderr, '');
  } finally {
    revoke(); if (child.exitCode === null) { child.kill('SIGKILL'); await exited; }
    await rm(directory, { recursive: true, force: true });
  }
});

test('Compiled default auth composition preserves warm efficiency, concurrent identities, live permissions, revocation and shutdown cancellation', { timeout: 30000 }, async t=>{
  const build=spawnSync(process.execPath,['backend/build.mjs'],{env:{PATH:process.env.PATH,NODE_ENV:'test'},encoding:'utf8',timeout:15000});assert.equal(build.status,0,build.stderr);
  const directory=await mkdtemp(join(tmpdir(),'becquerel-compiled-auth-'));await cp('backend/dist',directory,{recursive:true});
  const child=spawn(process.execPath,['--conditions=react-server','--import',resolve('tests/migration/helpers/offline-preload.mjs'),resolve('tests/migration/backend/compiled-fixture.cjs'),join(directory,'backend.cjs'),'auth-lifecycle'],{cwd:directory,env:{PATH:process.env.PATH,NODE_ENV:'production'},stdio:['ignore','pipe','pipe','ipc']});
  let stdout='',stderr='';child.stdout!.on('data',v=>{stdout+=v;});child.stderr!.on('data',v=>{stderr+=v;});
  const ready=deferred<number>(),pending=deferred(),cancelled=deferred();const replies=new Map<string,(value:any)=>void>();
  child.on('message',(value:any)=>{if(value.event==='ready')ready.resolve(value.port);if(value.event==='auth_pending')pending.resolve();if(value.event==='auth_cancelled')cancelled.resolve();if(value.event==='command'){replies.get(value.id)?.(value);replies.delete(value.id);}});
  let sequence=0;const command=(command:string,values?:unknown)=>new Promise<any>(resolve=>{const id=String(++sequence);replies.set(id,resolve);child.send({command,id,values});});
  const exited=once(child,'exit');let revoke=()=>{};
  try{
    const port=await within(ready.promise);revoke=await allowBackendPort(port);
    safe(await request(port),200);safe(await request(port,'/auth/me'),401);
    const auth=(token='synthetic-compiled-token')=>request(port,'/auth/me',['Authorization: Bearer '+token]);
    safe(await auth('forged'),401);safe(await auth(),200);await command('reset');
    safe(await auth(),200);const warm=await command('stats');assert.deepEqual([warm.authCalls,warm.dbCalls,warm.authWrites],[1,3,0]);
    const timings:number[]=[];for(let i=0;i<20;i++){const start=performance.now();safe(await auth(),200);timings.push(performance.now()-start);}
    timings.sort((a,b)=>a-b);t.diagnostic('Compiled warm /auth/me HTTP (zero artificial wire delay), ms: '+JSON.stringify(Object.fromEntries([50,90,95].map(p=>['p'+p,Number(timings[Math.ceil(timings.length*p/100)-1].toFixed(3))]))));
    const users=await Promise.all([auth(),auth('other')]);assert.deepEqual(users.map(r=>(r.body as any).userId),['synthetic-compiled-user','synthetic-compiled-other']);
    await command('update',{can_manage_second_look_catalog:false,can_manage_radiopaedia:true});
    assert.deepEqual((await auth()).body,{userId:'synthetic-compiled-user',approvedMember:true,permissions:{canManageSecondLookCatalog:false,canManageRadiopaedia:true}});
    await command('update',{is_active:false});safe(await auth(),403);await command('update',{is_active:true});
    const timed=auth('pending');await within(pending.promise);child.kill('SIGTERM');safe(await timed,503);await within(cancelled.promise);
    const [code]=await within(exited);assert.equal(code,0,stderr);assert.equal(stderr,'');assert.doesNotMatch(stdout,/sensitive@example|Bearer |SQL|service-role/);assert.equal(replies.size,0);
  }finally{revoke();if(child.exitCode===null){child.kill('SIGKILL');await exited;}await rm(directory,{recursive:true,force:true});}
});
