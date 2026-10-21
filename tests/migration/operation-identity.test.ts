import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { createLatencyRequestId, createLatencyTrace } from '../../lib/latency/trace';
import { USER_A, USER_B } from './helpers/route-harness';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
test('server and browser generators use standard cryptographic UUIDv4; supplied historical IDs stay stable', async () => {
  assert.match(createLatencyRequestId(), uuid); assert.match(createLatencyRequestId(), uuid);
  assert.notEqual(createLatencyRequestId(), createLatencyRequestId());
  const server = await readFile('lib/latency/trace.ts', 'utf8');
  assert.match(server, /import \{ randomUUID \} from "node:crypto"/);
  assert.match(server, /function createLatencyRequestId\(\): string \{\s+return randomUUID\(\);/);
  const browser = await readFile('components/BecquerelApp.tsx', 'utf8');
  assert.match(browser, /requestId: crypto.randomUUID\(\)/);
  assert.doesNotMatch(server + browser, /randomBytes\(3\)|new Uint8Array\(3\)|Math.random\(/);
  assert.equal(createLatencyTrace('review', 'BECQUEREL-LATENCY-ABC123').requestId, 'BECQUEREL-LATENCY-ABC123');
  const original = JSON.parse(await readFile('docs/azure-migration/source-fingerprints.json', 'utf8')).files;
  const originalBrowser = browser.replace('requestId: crypto.randomUUID(),', 'requestId: `BECQUEREL-LATENCY-${crypto.getRandomValues(new Uint8Array(3)).reduce((value, byte) => value + byte.toString(16).padStart(2, "0"), "").toUpperCase()}`,');
  assert.equal(createHash('sha256').update(originalBrowser).digest('hex'), original['components/BecquerelApp.tsx']);
  const originalServer = server.replace('import { randomUUID }', 'import { randomBytes }').replace('createLatencyRequestId(): string {', 'createLatencyRequestId() {').replace('return randomUUID();', 'return `BECQUEREL-LATENCY-${randomBytes(3).toString("hex").toUpperCase()}`;');
  assert.equal(createHash('sha256').update(originalServer).digest('hex'), original['lib/latency/trace.ts']);
});

test('actual additive SQL scopes operation identity, preserves old links and restricts resolver privileges', { timeout: 15000 }, async t => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      create table allowed_users(id uuid primary key,email text,first_name text,last_name text,is_active boolean);
      create table second_look_feedback(id uuid primary key,user_id uuid,surface text,feedback_key text,finding_key text,association_key text,study_tags text[],priority text,feedback text,shown_at timestamptz,feedback_at timestamptz);
    `);
    await db.exec(await readFile('supabase/migrations/20261003120000_second_look_phase1.sql', 'utf8'));
    await db.query('insert into auth.users values($1),($2)', [USER_A, USER_B]);
    const oldId = crypto.randomUUID(), oldExposure = crypto.randomUUID(), concept = crypto.randomUUID();
    await db.query("insert into review_events(id,user_id,request_id,canonical_study_type,modality,body_region) values($1,$2,'BECQUEREL-LATENCY-ABC123','ct_abdomen','ct','abdomen')", [oldId, USER_A]);
    await db.query("insert into second_look_concepts(id,concept_key,display_name,default_severity) values($1,'synthetic_check','Synthetic check','high')", [concept]);
    const exposure = (id: string, event: string, user: string) => db.query(`insert into second_look_exposures(id,review_event_id,user_id,second_look_concept_id,context_scope,feedback_key,finding_key,canonical_study_type,modality,body_region,severity,confidence,model_rank,display_rank) values($1,$2,$3,$4,'ct|abdomen|mass','mass__synthetic_check','mass','ct_abdomen','ct','abdomen','high','possible',1,1)`, [id, event, user, concept]);
    await exposure(oldExposure, oldId, USER_A);
    const oldFeedbackEvent = crypto.randomUUID();
    await db.query("select record_second_look_feedback($1,$2,$3,'useful')", [USER_A, oldExposure, oldFeedbackEvent]);
    await db.exec(await readFile('supabase/migrations/20261021150000_review_operation_identity.sql', 'utf8'));
    const resolve = async (user: string, operation: string) => (await db.query<{ id: string }>("select resolve_second_look_review_event($1,$2,'ct_abdomen','ct','abdomen','{}') id", [user, operation])).rows[0].id;
    await t.test('historical events, exposures and feedback remain linked; legacy retries reuse old event', async () => {
      assert.equal(await resolve(USER_A, 'BECQUEREL-LATENCY-ABC123'), oldId);
      await db.query("select record_second_look_feedback($1,$2,$3,'useful')", [USER_A, oldExposure, oldFeedbackEvent]);
      assert.equal((await db.query('select * from second_look_feedback_events')).rows.length, 1);
      assert.equal((await db.query<{ review_event_id: string }>('select review_event_id from second_look_exposures')).rows[0].review_event_id, oldId);
    });
    await t.test('identical submitted IDs across users resolve independent events and owned feedback', async () => {
      const b = await resolve(USER_B, 'BECQUEREL-LATENCY-ABC123'); assert.notEqual(b, oldId);
      assert.equal(await resolve(USER_B, 'BECQUEREL-LATENCY-ABC123'), b);
      const row = (await db.query<{ request_id: string; operation_id: string; user_id: string }>('select * from review_events where id=$1', [b])).rows[0];
      assert.match(row.request_id, uuid); assert.equal(row.operation_id, 'BECQUEREL-LATENCY-ABC123'); assert.equal(row.user_id, USER_B);
      const e = crypto.randomUUID(); await exposure(e, b, USER_B);
      await assert.rejects(db.query("select record_second_look_feedback($1,$2,$3,'useful')", [USER_A, e, crypto.randomUUID()]), /exposure not found/);
      await db.query("select record_second_look_feedback($1,$2,$3,'useful')", [USER_B, e, crypto.randomUUID()]);
      // Knowing the internal alias is not ownership evidence either.
      assert.notEqual(await resolve(USER_A, row.request_id), b);
    });
    await t.test('queued concurrent SQL callers deduplicate same user and separate different users', async () => {
      // PGlite serializes one connection: HTTP tests separately overlap requests.
      const [a, b, retry] = await Promise.all([resolve(USER_A, 'shared-synthetic-operation'), resolve(USER_B, 'shared-synthetic-operation'), resolve(USER_A, 'shared-synthetic-operation')]);
      assert.notEqual(a, b); assert.equal(a, retry);
      assert.notEqual(await resolve(USER_A, 'new-synthetic-operation'), a);
    });
    await t.test('old writer insert/upsert remains valid and initializes operation identity', async () => {
      await db.query("insert into review_events(user_id,request_id,canonical_study_type,modality,body_region) values($1,'old-writer-operation','ct_abdomen','ct','abdomen') on conflict(request_id) do nothing", [USER_A]);
      const id = await resolve(USER_A, 'old-writer-operation');
      await db.query("insert into review_events(user_id,request_id,canonical_study_type,modality,body_region) values($1,'old-writer-operation','ct_abdomen','ct','abdomen') on conflict(request_id) do nothing", [USER_A]);
      assert.equal(await resolve(USER_A, 'old-writer-operation'), id);
    });
    await t.test('invalid operations and unauthorized SQL roles fail without granting identity', async () => {
      await assert.rejects(resolve(USER_A, 'short'), /Invalid review operation/);
      await assert.rejects(resolve(USER_A, 'a'.repeat(161)), /Invalid review operation/);
      await assert.rejects(db.query("select resolve_second_look_review_event($1,'invalid-context-operation','invalid context','ct','abdomen','{}')", [USER_A]), /check constraint/);
      assert.equal((await db.query("select * from review_events where operation_id='invalid-context-operation'")).rows.length, 0);
      for (const role of ['anon', 'authenticated']) {
        await db.exec('set role ' + role);
        await assert.rejects(resolve(USER_A, 'shared-synthetic-operation'), /permission denied/);
        await db.exec('reset role');
      }
      // Emulate Supabase's existing service-role table grants; the RPC is invoker.
      await db.exec('grant select, insert on review_events to service_role; set role service_role');
      assert.ok(await resolve(USER_A, 'service-role-operation'));
      await db.exec('reset role');
    });
  } finally { await db.close(); }
});
