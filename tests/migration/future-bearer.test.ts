import test from 'node:test';
import assert from 'node:assert/strict';
import { AuthApiError, AuthRetryableFetchError, type User, type UserResponse } from '@supabase/supabase-js';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { RouteHarness, requireLocal, USER_A, USER_B, deferred } from './helpers/route-harness';
import type { BearerDependencies } from '../../lib/auth/bearer-user';

const api = () => requireLocal('./lib/auth/bearer-user.ts') as typeof import('../../lib/auth/bearer-user');
const policy = () => requireLocal('./lib/auth/authorization-policy.ts') as typeof import('../../lib/auth/authorization-policy');
const identity = (id = USER_A) => ({ id, email: id === USER_A ? 'member0@example.invalid' : 'member1@example.invalid' }) as User;
const verified = (user = identity()): UserResponse => ({ data: { user }, error: null });
function dependencies(verify: BearerDependencies['verifyToken'] = async () => verified()): BearerDependencies {
  return {
    verifyToken: verify,
    authorizeUser: policy().ensureAuthorizedProfile,
    developerPermission: requireLocal('./lib/second-look/catalog.ts').canManageSecondLookCatalog,
    mappingPermission: requireLocal('./lib/radiopaedia/topicMapping.ts').canManageRadiopaedia,
  };
}
function failure(status: number, code?: string) {
  return (error: unknown) => {
    assert.ok(error instanceof api().BearerAuthorizationError);
    assert.equal(error.status, status);
    if (code) assert.equal(error.code, code);
    assert.equal(error.message, 'Access unavailable.');
    assert.doesNotMatch(JSON.stringify(error), /private-token|provider secret|SQL|session/);
    return true;
  };
}
async function isolated(run: (h: RouteHarness) => Promise<void>) {
  const h = new RouteHarness().install();
  try { await run(h); } finally { await h.close(); }
}

// These cases test the REAL adapter's response to controlled provider rejection.
// They do not cryptographically validate synthetic tokens or prove deployed revocation.
for (const scenario of ['expired token', 'wrong Supabase project/issuer', 'invalid signature', 'revoked user as supported by selected verifier']) {
  test(`Bearer original requirement: ${scenario}; controlled verifier rejection → 401`, () => isolated(async h => {
    const seen: string[] = [];
    const deps = dependencies(async token => {
      seen.push(token);
      return { data: { user: null }, error: new AuthApiError('provider secret', 401, 'bad_jwt') };
    });
    await assert.rejects(api().requireBearerAuthorizedUser('Bearer private-token', deps), failure(401, 'invalid_token'));
    assert.deepEqual(seen, ['private-token']);
    assert.equal(h.calls.length, 0, 'Unverified credentials must not reach membership/provisioning.');
  }));
}

test('Bearer original requirement: missing bearer token → 401, before verification', () => isolated(async h => {
  await assert.rejects(api().requireBearerAuthorizedUser(null, dependencies(async () => { throw new Error('Verifier must not run'); })), failure(401, 'missing_credentials'));
  assert.equal(h.calls.length, 0);
}));
test('Bearer original requirement: malformed token/header → 401, before verification', () => isolated(async h => {
  for (const header of ['', 'Bearer', 'Bearer ', 'Bearer  ', 'Bearer  token', ' Bearer token', 'Bearer token ', 'Bearer a,b', 'Bearer a, Bearer b', 'Basic token', 'Bearer a\nb', 'Bearer a\tb', 'Bearer token\n', 'Bearer token\r', 'Bearer token\r\n', 'Bearer ' + 'a'.repeat(16385)]) {
    await assert.rejects(api().requireBearerAuthorizedUser(header, dependencies(async () => { assert.fail('No verification for malformed headers'); })), failure(401));
  }
  const headers = new Headers(); headers.append('Authorization', 'Bearer a'); headers.append('Authorization', 'Bearer b');
  await assert.rejects(api().requireBearerAuthorizedUser(headers.get('authorization'), dependencies()), failure(401));
  assert.equal(h.calls.length, 0);
}));
test('Bearer original requirement: valid token plus active membership → authorized; provisioning/preferences match cookies', () => isolated(async h => {
  const user = { ...identity(), email: '  MEMBER0@EXAMPLE.INVALID  ' };
  const deps = dependencies(async token => { assert.equal(token, 'private-token'); return verified(user); });
  const bearer = await api().requireBearerAuthorizedUser('bEaReR private-token', deps);
  const cookie = await requireLocal('./lib/auth/authorized-user.ts').requireAuthorizedUser();
  assert.equal(requireLocal('./lib/auth/authorized-user.ts').ensureAuthorizedProfile, policy().ensureAuthorizedProfile);
  assert.deepEqual(bearer.profile, cookie.profile);
  assert.deepEqual(bearer.preferences, cookie.preferences);
  assert.equal(bearer.profile.email, 'member0@example.invalid');
  assert.deepEqual(bearer.permissions, { canManageSecondLookCatalog: false, canManageRadiopaedia: false });
  assert.equal(h.tables.profiles.length, 1); assert.equal(h.tables.user_preferences.length, 1);
  h.tables.user_preferences[0].theme = 'monochromatic';
  await api().requireBearerAuthorizedUser('Bearer private-token', deps);
  assert.equal(h.tables.user_preferences[0].theme, 'monochromatic', 'Initialization must not overwrite saved preferences.');
  assert.doesNotMatch(JSON.stringify(bearer), /private-token/);
}));
test('Bearer original requirement: valid token but unapproved user → 403 without provisioning', () => isolated(async h => {
  h.tables.allowed_users = [];
  await assert.rejects(api().requireBearerAuthorizedUser('Bearer token', dependencies()), failure(403, 'membership_denied'));
  assert.equal(h.tables.profiles.length, 0); assert.equal(h.tables.user_preferences.length, 0);
}));
test('Bearer original requirement: deactivation and permission changes apply next request', () => isolated(async h => {
  const deps = dependencies(); const auth = () => api().requireBearerAuthorizedUser('Bearer token', deps);
  h.tables.allowed_users[0].can_manage_second_look_catalog = true;
  const first = await auth(); api().requireBearerPermission(first, 'canManageSecondLookCatalog');
  assert.throws(() => api().requireBearerPermission(first, 'canManageRadiopaedia'), failure(403));
  h.tables.allowed_users[0].can_manage_second_look_catalog = false;
  h.tables.allowed_users[0].can_manage_radiopaedia = true;
  const second = await auth(); api().requireBearerPermission(second, 'canManageRadiopaedia');
  assert.throws(() => api().requireBearerPermission(second, 'canManageSecondLookCatalog'), failure(403));
  h.tables.allowed_users[0].can_manage_radiopaedia = false;
  const third = await auth(); assert.throws(() => api().requireBearerPermission(third, 'canManageRadiopaedia'), failure(403));
  h.tables.allowed_users[0].is_active = false;
  await assert.rejects(auth(), failure(403));
}));
test('Bearer original requirement: caller user ID/role cannot override verified identity (body validation remains downstream)', () => isolated(async h => {
  const request = new Request('https://backend.invalid', { method: 'POST', headers: { Authorization: 'Bearer token' }, body: JSON.stringify({ userId: USER_B, email: 'member1@example.invalid', can_manage_second_look_catalog: true }) });
  const context = await api().requireBearerAuthorizedUser(request.headers.get('authorization'), dependencies());
  assert.equal(context.authUser.id, USER_A); assert.equal(context.profile.userId, USER_A);
  assert.equal(h.tables.profiles[0].user_id, USER_A);
  assert.equal(context.permissions.canManageSecondLookCatalog, false);
  // Existing strict clinical schemas, rather than this header-only adapter, own HTTP 400.
  assert.equal(request.bodyUsed, false);
}));
test('Bearer original requirement: another user clinical-activity ownership → 403', () => isolated(async h => {
  const user = await api().requireBearerAuthorizedUser('Bearer token', dependencies());
  h.tables.second_look_exposures.push({ id: 'resource-b', user_id: USER_B });
  const resource = h.tables.second_look_exposures[0];
  assert.throws(() => api().requireBearerResourceOwner(user, resource.user_id), failure(403));
  api().requireBearerResourceOwner(user, USER_A);
}));

test('Bearer rejects absent/unusable verified identity and ignores identity-like provider error data', () => isolated(async h => {
  for (const response of [ { data: { user: null }, error: null }, {}, { data: { user: { email: 'member0@example.invalid' } }, error: null }, { data: { user: { id: USER_A, email: ' ' } }, error: null }, { data: { user: identity() }, error: new AuthApiError('provider secret', 401, 'bad_jwt') } ]) {
    await assert.rejects(api().requireBearerAuthorizedUser('Bearer token', dependencies(async () => response as UserResponse)), failure(401));
  }
  assert.equal(h.calls.length, 0);
}));
test('Bearer safe failures: dependency outages, exceptions, provisioning failure, and permission failures', () => isolated(async h => {
  for (const error of [new AuthRetryableFetchError('provider secret', 0), new AuthApiError('provider secret', 503, 'unexpected_failure'), new AuthApiError('provider secret', 429, 'over_request_rate_limit')]) {
    await assert.rejects(api().requireBearerAuthorizedUser('Bearer token', dependencies(async () => ({ data: { user: null }, error }))), failure(503, 'provider_unavailable'));
  }
  await assert.rejects(api().requireBearerAuthorizedUser('Bearer token', dependencies(async () => { throw new Error('provider secret'); })), failure(500));
  for (const table of ['allowed_users', 'profiles', 'user_preferences']) {
    h.failures.add(table);
    await assert.rejects(api().requireBearerAuthorizedUser('Bearer token', dependencies()), failure(500));
    h.failures.delete(table);
  }
  const deps = dependencies(); deps.mappingPermission = async () => { throw new Error('SQL secret'); };
  await assert.rejects(api().requireBearerAuthorizedUser('Bearer token', deps), failure(500));
}));
test('Bearer concurrent and sequential requests retain separate users, permissions and profile ownership', () => isolated(async h => {
  h.tables.allowed_users[0].can_manage_second_look_catalog = true;
  h.tables.allowed_users[1].can_manage_radiopaedia = true;
  const gate = deferred(); const seen: string[] = [];
  const deps = dependencies(async token => { seen.push(token); await gate.promise; return verified(identity(token === 'a' ? USER_A : USER_B)); });
  const a = api().requireBearerAuthorizedUser('Bearer a', deps), b = api().requireBearerAuthorizedUser('Bearer b', deps);
  assert.deepEqual(seen, ['a', 'b']); gate.resolve();
  const [one, two] = await Promise.all([a, b]);
  assert.equal(one.authUser.id, USER_A); assert.equal(two.authUser.id, USER_B);
  assert.deepEqual(one.permissions, { canManageSecondLookCatalog: true, canManageRadiopaedia: false });
  assert.deepEqual(two.permissions, { canManageSecondLookCatalog: false, canManageRadiopaedia: true });
  assert.equal((await api().requireBearerAuthorizedUser('Bearer b', deps)).profile.userId, USER_B);
  assert.equal(h.tables.profiles.length, 2); assert.equal(h.tables.user_preferences.length, 2);
}));

test('Production verifier uses installed Supabase getUser(token), configured public key, exact Auth URL, and request-local tokens', async () => {
  const savedFetch = globalThis.fetch;
  const keys = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_URL'] as const;
  const previous = keys.map(key => process.env[key]);
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://project.invalid';
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'synthetic-public-key';
  process.env.SUPABASE_URL = 'https://project.invalid';
  const tokens: string[] = [];
  globalThis.fetch = async (input, init) => {
    const req = new Request(input, init); assert.equal(req.url, 'https://project.invalid/auth/v1/user'); assert.equal(req.method, 'GET');
    assert.equal(req.headers.get('apikey'), 'synthetic-public-key');
    const token = req.headers.get('authorization')!; tokens.push(token);
    return Response.json({ ...identity(token === 'Bearer a' ? USER_A : USER_B), aud: 'authenticated' });
  };
  try {
    const [a, b] = await Promise.all([api().verifySupabaseAccessToken('a'), api().verifySupabaseAccessToken('b')]);
    assert.equal(a.data.user?.id, USER_A); assert.equal(b.data.user?.id, USER_B); assert.deepEqual(tokens.sort(), ['Bearer a', 'Bearer b']);
    process.env.SUPABASE_URL = 'https://other-project.invalid';
    await assert.rejects(api().verifySupabaseAccessToken('a'), /configuration mismatch/);
    assert.equal(tokens.length, 2, 'Project mismatch must fail before any network request.');
  } finally {
    globalThis.fetch = savedFetch;
    keys.forEach((key, i) => { if (previous[i] === undefined) delete process.env[key]; else process.env[key] = previous[i]; });
  }
});

test('Production bearer composition verifies via Auth then provisions via admin without forwarding the user token to REST', () => isolated(async h => {
  const keys = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'] as const;
  const previous = keys.map(key => process.env[key]);
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://migration-db.invalid';
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'synthetic-public-key';
  let authCalls = 0; let rejectToken = false;
  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    if (request.url === 'https://migration-db.invalid/auth/v1/user') {
      authCalls++;
      assert.equal(request.headers.get('apikey'), 'synthetic-public-key');
      assert.equal(request.headers.get('authorization'), 'Bearer private-token');
      return rejectToken ? Response.json({ code: 'bad_jwt', msg: 'provider secret' }, { status: 401 }) : Response.json(identity());
    }
    assert.equal(new URL(request.url).origin, 'https://migration-db.invalid');
    assert.notEqual(request.headers.get('authorization'), 'Bearer private-token');
    return h.fetch(request);
  };
  try {
    const context = await api().requireBearerAuthorizedUser('Bearer private-token');
    assert.equal(context.profile.userId, USER_A); assert.equal(authCalls, 1);
    const before = h.calls.length; rejectToken = true;
    await assert.rejects(api().requireBearerAuthorizedUser('Bearer private-token'), failure(401, 'invalid_token'));
    assert.equal(authCalls, 2); assert.equal(h.calls.length, before, 'Provider denial cannot reach database operations.');
  } finally {
    keys.forEach((key, i) => { if (previous[i] === undefined) delete process.env[key]; else process.env[key] = previous[i]; });
  }
}));

test('Permission lookups complete within the authorization lifecycle, including failure', () => isolated(async () => {
  const started = deferred(), finish = deferred(); let mappingStarted = false;
  const deps = dependencies();
  deps.developerPermission = async () => { started.resolve(); await finish.promise; return true; };
  deps.mappingPermission = async () => { mappingStarted = true; throw new Error('provider secret'); };
  let settled = false;
  const pending = api().requireBearerAuthorizedUser('Bearer token', deps).finally(() => { settled = true; });
  const rejected = assert.rejects(pending, failure(500));
  await started.promise;
  assert.equal(settled, false); assert.equal(mappingStarted, false);
  finish.resolve(); await rejected;
  assert.equal(settled, true); assert.equal(mappingStarted, true);
}));

test('Bearer imports and executes in standalone Node with server-only condition, without Next mocks or Next runtime imports', () => {
  const script = `
    const { createRequire } = await import('node:module');
    const require = createRequire(process.cwd() + '/package.json');
    const assert = require('node:assert/strict');
    const bearer = require('./lib/auth/bearer-user.ts');
    const policy = require('./lib/auth/authorization-policy.ts');
    const user = {id:'synthetic-user', email:'synthetic@example.invalid'};
    const result = await bearer.requireBearerAuthorizedUser('Bearer token', {
      verifyToken: async token => {assert.equal(token,'token');return {data:{user},error:null}},
      authorizeUser: async authUser => ({authUser, profile:{userId:authUser.id,email:authUser.email},preferences:policy.DEFAULT_PREFERENCES}),
      developerPermission: async () => false, mappingPermission: async () => false
    });
    assert.equal(result.authUser.id,'synthetic-user');
    assert.ok(!Object.keys(require.cache).some(path => ['next','react','react-dom'].some(name => path.includes('/node_modules/' + name + '/'))));
  `;
  const child = spawnSync(process.execPath, ['--conditions=react-server', '--import', resolve('tests/migration/helpers/offline-preload.mjs'), '--import', 'tsx', '--input-type=module', '-e', script], { encoding: 'utf8', timeout: 10000, env: { PATH: process.env.PATH, NODE_ENV: 'test' } });
  assert.equal(child.status, 0, child.stderr + child.stdout);
});

test('Membership/provisioning policy remains byte-identical after removing only reviewed optional cancellation plumbing', () => {
  const source = readFileSync('lib/auth/authorization-policy.ts', 'utf8');
  // Keep the ORIGINAL frozen digest. Only finite Task 4A.1 transport additions
  // are normalized; membership, identities, defaults, predicates and writes remain frozen.
  const body = source.slice(source.indexOf('export async function ensureAuthorizedProfile'))
    .replace('user: User, signal?: AbortSignal', 'user: User')
    .replaceAll('  checkAuthenticationCancellation(signal);\n', '')
    .replace('createAdminClient(signal)', 'createAdminClient()')
    .replaceAll('authenticationQuery(admin', 'admin')
    .replaceAll(', signal).maybeSingle()', '.maybeSingle()')
    .replaceAll(', signal).single()', '.single()')
    .replace('ignoreDuplicates: true }), signal)', 'ignoreDuplicates: true })');
  assert.equal(createHash('sha256').update(body).digest('hex'), '43a9ffe79586684706b07925677e8a29f759386fb07928f51bc6a19bb2abee38');
});
