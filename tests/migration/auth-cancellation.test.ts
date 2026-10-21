import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { getEventListeners } from 'node:events';
import type { User } from '@supabase/supabase-js';
import { requireBearerAuthorizedUser, BearerAuthorizationError, type BearerDependencies } from '../../lib/auth/bearer-user';
import { ensureAuthorizedProfile } from '../../lib/auth/authorization-policy';
import { canManageSecondLookCatalog } from '../../lib/second-look/catalog';
import { canManageRadiopaedia } from '../../lib/radiopaedia/topicMapping';
import { RouteHarness, deferred, USER_A, USER_B, requireLocal } from './helpers/route-harness';

const identity = (id = USER_A) => ({ id, email: id === USER_A ? 'member0@example.invalid' : 'member1@example.invalid' }) as User;
const cancelled = (error: unknown) => {
  assert.ok(error instanceof BearerAuthorizationError);
  assert.equal(error.code, 'authentication_cancelled'); assert.equal(error.status, 503);
  assert.doesNotMatch(JSON.stringify(error), /private-reason|token-value|SQL/);
  return true;
};
async function within<T>(promise: Promise<T>, ms = 1500): Promise<T> {
  let timer!: ReturnType<typeof setTimeout>;
  try { return await Promise.race([promise, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Cancellation synchronization deadline exceeded.')), ms); })]); }
  finally { clearTimeout(timer); }
}
async function fixture(run: (h: RouteHarness) => Promise<void>) {
  const h = new RouteHarness().install();
  const keys = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'];
  const previous = keys.map(key => process.env[key]);
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://migration-db.invalid';
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'synthetic-public-key';
  try { await run(h); }
  finally {
    await h.close();
    keys.forEach((key, i) => { if (previous[i] === undefined) delete process.env[key]; else process.env[key] = previous[i]; });
  }
}
function dependencies(verify: BearerDependencies['verifyToken']): BearerDependencies {
  return { verifyToken: verify, authorizeUser: ensureAuthorizedProfile, developerPermission: canManageSecondLookCatalog, mappingPermission: canManageRadiopaedia };
}
function abortable(signal: AbortSignal): Promise<never> {
  return new Promise((_, reject) => {
    const abort = () => reject(new DOMException('Synthetic aborted transport', 'AbortError'));
    if (signal.aborted) abort(); else signal.addEventListener('abort', abort, { once: true });
  });
}

test('Pre-cancelled bearer work makes no verifier, membership or provisioning call', () => fixture(async h => {
  const controller = new AbortController(); controller.abort('private-reason');
  await assert.rejects(requireBearerAuthorizedUser('Bearer token-value', dependencies(async () => { assert.fail('Cancelled verifier cannot start'); }), controller.signal), cancelled);
  assert.equal(h.calls.length, 0);
}));
test('Cancellation after verification prevents membership/provisioning even when a dependency ignores its signal', () => fixture(async h => {
  const controller = new AbortController();
  const deps = dependencies(async (_, signal) => { assert.equal(signal, controller.signal); controller.abort(); return { data: { user: identity() }, error: null }; });
  await assert.rejects(requireBearerAuthorizedUser('Bearer token-value', deps, controller.signal), cancelled);
  assert.equal(h.calls.length, 0);
}));
test('Actual installed Supabase Auth getUser transport receives cancellation and cannot advance to database policy', () => fixture(async h => {
  const entered = deferred(), controller = new AbortController(); let transportSignal: AbortSignal | undefined;
  globalThis.fetch = async (input, init) => {
    assert.equal(String(input), 'https://migration-db.invalid/auth/v1/user');
    transportSignal = init?.signal as AbortSignal; assert.equal(transportSignal, controller.signal);
    entered.resolve(); return abortable(transportSignal);
  };
  const pending = requireBearerAuthorizedUser('Bearer token-value', undefined, controller.signal);
  const rejected = assert.rejects(pending, cancelled);
  try { await within(entered.promise); controller.abort('private-reason'); await within(rejected); }
  finally { controller.abort(); await rejected; }
  assert.equal(transportSignal?.aborted, true); assert.equal(getEventListeners(controller.signal, 'abort').length, 0);
  assert.equal(h.calls.length, 0);
}));

for (const [stage, expectedCalls] of [['membership', 1], ['profile_read', 2], ['profile_write', 3], ['preference_read', 4], ['preference_insert', 5], ['preference_reread', 6], ['developer', 7], ['mapping', 8]] as const) {
  test(`Cancellation during non-cooperative ${stage} transport never starts a later operation or grants a context`, () => fixture(async h => {
    const controller = new AbortController(), entered = deferred(), finish = deferred();
    let preferenceReads = 0;
    const selectStage = (request: Request) => {
      const url = new URL(request.url), select = url.searchParams.get('select') ?? '';
      if (url.pathname.endsWith('/allowed_users')) return select === 'can_manage_second_look_catalog' ? 'developer' : select === 'can_manage_radiopaedia' ? 'mapping' : 'membership';
      if (url.pathname.endsWith('/profiles')) return request.method === 'POST' ? 'profile_write' : 'profile_read';
      return request.method === 'POST' ? 'preference_insert' : ++preferenceReads === 1 ? 'preference_read' : 'preference_reread';
    };
    globalThis.fetch = async (input, init) => {
      assert.equal(init?.signal, controller.signal, 'Both Auth and every real PostgREST query carry this request signal.');
      const request = new Request(input, init);
      if (new URL(request.url).pathname === '/auth/v1/user') return Response.json(identity());
      const result = await h.fetch(request);
      if (selectStage(request) === stage) { entered.resolve(); await finish.promise; } // Deliberately cannot abort/undo this simulated remote operation.
      return result;
    };
    const pending = requireBearerAuthorizedUser('Bearer token-value', stage === 'developer' || stage === 'mapping' ? dependencies(async () => ({ data: { user: identity() }, error: null })) : undefined, controller.signal);
    const rejected = assert.rejects(pending, cancelled);
    try {
      await within(entered.promise); assert.equal(h.calls.length, expectedCalls);
      controller.abort();
      if (!['membership', 'profile_read'].includes(stage)) assert.equal(h.tables.profiles.length, 1, 'An already applied profile write is not rolled back.');
    } finally { controller.abort(); finish.resolve(); await rejected; }
    assert.equal(h.calls.length, expectedCalls, 'No later lookup or mutation may start after cancellation.');
    if (stage === 'profile_read' || stage === 'profile_write') assert.equal(h.tables.user_preferences.length, 0);
  }));
}

test('Abort propagates through the real PostgREST query signal into SDK retry waits', () => fixture(async h => {
  const controller = new AbortController(), sleeping = deferred(); let attempts = 0;
  const original = controller.signal.addEventListener;
  controller.signal.addEventListener = function (...args: Parameters<AbortSignal['addEventListener']>) {
    const result = original.apply(this, args);
    if (args[0] === 'abort' && typeof args[1] === 'function' && args[1].name === 'onAbort') sleeping.resolve();
    return result;
  };
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    if (url.pathname === '/auth/v1/user') return Response.json(identity());
    assert.ok(url.pathname.endsWith('/allowed_users')); assert.equal(init?.signal, controller.signal);
    attempts++; return Response.json({ message: 'Synthetic retryable outage' }, { status: 503, headers: { 'Retry-After': '2' } });
  };
  const rejected = assert.rejects(requireBearerAuthorizedUser('Bearer token-value', undefined, controller.signal), cancelled);
  try { await within(sleeping.promise); controller.abort(); await within(rejected); }
  finally { controller.abort(); await rejected; controller.signal.addEventListener = original; }
  assert.equal(attempts, 1, 'Cancelled retry cannot initiate another wire request.');
  assert.equal(h.tables.profiles.length, 0);
  // Installed SDK sleep clears its timer on abort but leaves one inert listener
  // on the already-aborted request signal. It is released with that signal; no
  // operation/timer survives (the child exits well before the 2-second retry).
  assert.deepEqual(getEventListeners(controller.signal, 'abort').map(listener => listener.name), ['onAbort']);
}));
test('Concurrent production verifier/query clients keep signals and identities separate when only one is cancelled', () => fixture(async h => {
  const a = new AbortController(), b = new AbortController(), entered = deferred();
  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    if (new URL(request.url).pathname === '/auth/v1/user') {
      if (request.headers.get('authorization') === 'Bearer a') { assert.equal(init?.signal, a.signal); entered.resolve(); return abortable(a.signal); }
      assert.equal(init?.signal, b.signal); return Response.json(identity(USER_B));
    }
    assert.equal(init?.signal, b.signal); return h.fetch(request);
  };
  const failed = assert.rejects(requireBearerAuthorizedUser('Bearer a', undefined, a.signal), cancelled);
  try {
    await within(entered.promise);
    const user = await requireBearerAuthorizedUser('Bearer b', undefined, b.signal);
    assert.equal(user.authUser.id, USER_B); a.abort(); await within(failed);
    assert.equal(b.signal.aborted, false); assert.deepEqual(h.tables.profiles.map(row => row.user_id), [USER_B]);
  } finally { a.abort(); await failed; }
}));
test('Cookie policy still uses signal-free transport and existing provisioned preferences', () => fixture(async h => {
  globalThis.fetch = async (input, init) => { assert.equal(init?.signal, undefined); return h.fetch(input, init); };
  const cookie = await requireLocal('./lib/auth/authorized-user.ts').requireAuthorizedUser();
  assert.equal(cookie.authUser.id, USER_A); assert.equal(h.tables.profiles.length, 1);
  h.tables.user_preferences[0].theme = 'warm';
  const again = await requireLocal('./lib/auth/authorized-user.ts').requireAuthorizedUser();
  assert.equal(again.preferences.theme, 'warm'); assert.equal(h.tables.profiles.length, 1); assert.equal(h.tables.user_preferences.length, 1);
}));


test('Existing catalog/mapping files remain frozen outside optional authentication-cancellation plumbing', () => {
  const original = JSON.parse(readFileSync('docs/azure-migration/source-fingerprints.json', 'utf8'));
  for (const file of ['lib/second-look/catalog.ts', 'lib/radiopaedia/topicMapping.ts']) {
    const normalized = readFileSync(file, 'utf8')
      .replace('import { authenticationQuery, checkAuthenticationCancellation } from "@/lib/auth/cancellation";\n\n', '')
      .replace('email: string, signal?: AbortSignal', 'email: string')
      .replace('topics: LearnTopic[], signal?: AbortSignal', 'topics: LearnTopic[]')
      .replace('loadSecondLookCorpus(signal?: AbortSignal)', 'loadSecondLookCorpus()')
      .replace('await settledQueries([', 'await Promise.all([')
      .replace(/\nasync function settledQueries<[\s\S]*$/, '')
      .replace(/^[ \t]*checkAuthenticationCancellation\(signal\);\n/gm, '')
      .replaceAll('createAdminClient(signal)', 'createAdminClient()')
      .replaceAll('authenticationQuery(db', 'db')
      .replaceAll(', signal), { operation:', ', { operation:')
      .replace(', signal).maybeSingle()', '.maybeSingle()');
    assert.equal(createHash('sha256').update(normalized).digest('hex'), original.files[file]);
  }
});
