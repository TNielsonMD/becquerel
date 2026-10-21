import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { PGlite } from '@electric-sql/pglite';
import { USER_A, USER_B } from './helpers/route-harness';
import { initializeSecondLookDatabase, CONCEPT_A, CONCEPT_B, SEEN, exposure, persist } from './helpers/second-look-database';

test('actual Second Look transaction SQL protects linked state, identity and uncertain completion', { timeout: 30000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'becquerel-transaction-'));
  let db = new PGlite(directory);
  const counts = async () => Promise.all(['review_events', 'second_look_exposures', 'second_look_user_utility_state'].map(async table => (await db.query<{ n: number }>('select count(*)::int n from ' + table)).rows[0].n));
  const reset = async () => db.exec('truncate review_events,second_look_exposures,second_look_feedback_events,second_look_user_utility_state,second_look_feedback cascade');
  const fault = async (table: string, timing: string, condition = 'true', code = 'P0001') => {
    await db.exec(`create function synthetic_fault() returns trigger language plpgsql as $$ begin if ${condition} then raise exception 'Synthetic transaction failure' using errcode='${code}'; end if; return new; end $$; create trigger synthetic_failure ${timing} on ${table} for each row execute function synthetic_fault()`);
  };
  const removeFault = async (table: string) => db.exec(`drop trigger synthetic_failure on ${table}; drop function synthetic_fault()`);
  try {
    await initializeSecondLookDatabase(db);
    await t.test('success commits an owned event, complete exposure batch and seen state', async () => {
      const result = await persist(db, USER_A, 'atomic-success-operation', [exposure(), exposure(CONCEPT_B, 2)]);
      assert.equal(result.rows[0].value.length, 2); assert.deepEqual(await counts(), [1, 2, 2]);
      assert.equal((await db.query<{ n: number }>('select count(*)::int n from second_look_exposures e join review_events r on r.id=e.review_event_id where e.user_id<>r.user_id')).rows[0].n, 0);
    });
    for (const [label, table, timing, condition, code] of [
      ['before first mutation', 'review_events', 'before insert', 'true', 'P0001'],
      ['after event creation', 'second_look_exposures', 'before insert', 'true', 'P0001'],
      ['during second exposure', 'second_look_exposures', 'before insert', 'new.model_rank=2', 'P0001'],
      ['after exposure batch / first utility row', 'second_look_user_utility_state', 'after insert', 'true', 'P0001'],
      ['during second utility row', 'second_look_user_utility_state', 'after insert', "new.second_look_concept_id='10000000-0000-4000-8000-000000000002'::uuid", 'P0001'],
      ['during utility update', 'second_look_user_utility_state', 'before update', 'true', 'P0001'],
      ['database cancellation after mutation', 'second_look_user_utility_state', 'after insert', 'true', '57014'],
    ]) await t.test('rollback: ' + label, async () => {
      await reset(); await fault(table, timing, condition, code);
      try { await assert.rejects(persist(db, USER_A, 'rollback-operation', [exposure(), exposure(CONCEPT_B, 2)]), /Synthetic transaction failure/); }
      finally { await removeFault(table); }
      assert.deepEqual(await counts(), [0, 0, 0]);
      assert.equal((await db.query('select * from second_look_concepts')).rows.length, 2, 'Global concepts deliberately remain independently durable.');
      assert.equal((await persist(db, USER_A, 'rollback-operation')).rows[0].value.length, 1);
    });
    await t.test('real constraints reject a missing concept and roll back all linked writes', async () => {
      await reset(); await assert.rejects(persist(db, USER_A, 'missing-concept-operation', [exposure(), exposure(crypto.randomUUID(), 2)]), /foreign key constraint/);
      assert.deepEqual(await counts(), [0, 0, 0]);
    });
    await t.test('same-user retries keep IDs; identical IDs across users and new operations stay independent', async () => {
      await reset();
      const a = (await persist(db)).rows[0].value;
      const [retry, b] = await Promise.all([persist(db), persist(db, USER_B)]);
      assert.deepEqual(retry.rows[0].value, a); assert.notEqual(b.rows[0].value[0].id, a[0].id);
      await persist(db, USER_A, 'separate-legitimate-review'); assert.deepEqual(await counts(), [3, 3, 2]);
      assert.equal((await db.query('select * from second_look_exposures where user_id=$1', [USER_B])).rows.length, 1);
    });
    await t.test('historical partial event and committed exposures are repaired without rewriting feedback IDs or ratings', async () => {
      await reset();
      const id = (await db.query<{ id: string }>("select resolve_second_look_review_event($1,'BECQUEREL-LATENCY-ABC123','ct_abdomen','ct','abdomen','{}') id", [USER_A])).rows[0].id;
      await fault('second_look_exposures', 'before insert');
      try { await assert.rejects(persist(db, USER_A, 'BECQUEREL-LATENCY-ABC123')); } finally { await removeFault('second_look_exposures'); }
      assert.deepEqual(await counts(), [1, 0, 0]);
      const a = (await persist(db, USER_A, 'BECQUEREL-LATENCY-ABC123')).rows[0].value[0];
      const vote = crypto.randomUUID(); await db.query("select record_second_look_feedback($1,$2,$3,'useful')", [USER_A, a.id, vote]);
      await persist(db, USER_A, 'BECQUEREL-LATENCY-ABC123');
      assert.equal((await db.query<{ id: string }>('select id from review_events')).rows[0].id, id);
      assert.equal((await db.query<{ utility_state: string }>('select utility_state from second_look_user_utility_state')).rows[0].utility_state, 'useful');
      assert.equal((await db.query('select * from second_look_feedback_events')).rows.length, 1);
      await assert.rejects(db.query("select record_second_look_feedback($1,$2,$3,'useful')", [USER_B, a.id, crypto.randomUUID()]), /exposure not found/);
    });
    await t.test('pre-existing state survives a failed transaction without timestamp/rating corruption', async () => {
      await reset(); await persist(db);
      const before = (await db.query('select * from second_look_user_utility_state')).rows;
      await fault('second_look_user_utility_state', 'before update');
      try { await assert.rejects(persist(db, USER_A, 'later-failed-operation')); } finally { await removeFault('second_look_user_utility_state'); }
      assert.deepEqual(await counts(), [1, 1, 1]); assert.deepEqual((await db.query('select * from second_look_user_utility_state')).rows, before);
    });
    await t.test('RPC denies browser roles, supplied ownership fields and inconsistent historical ownership', async () => {
      await reset();
      for (const role of ['anon', 'authenticated']) {
        await db.exec('set role ' + role); await assert.rejects(persist(db), /permission denied/); await db.exec('reset role');
      }
      await assert.rejects(persist(db, USER_A, 'bad-ownership-operation', [{ ...exposure(), user_id: USER_B } as any]), /ownership violation/);
      assert.deepEqual(await counts(), [0, 0, 0]);
      await persist(db);
      // Deliberately construct an inconsistent historical row with the existing schema.
      await db.query('update second_look_exposures set user_id=$1', [USER_B]);
      await assert.rejects(persist(db), /ownership violation/);
      assert.deepEqual(await counts(), [1, 1, 1]);
    });
    await t.test('an exposure UUID belonging to another user is rejected without adopting or suppressing ownership', async () => {
      await reset(); const owned = (await persist(db)).rows[0].value[0];
      await assert.rejects(persist(db, USER_B, 'attacker-exposure-operation', [{ ...exposure(), id: owned.id }]), /unique constraint/);
      assert.deepEqual(await counts(), [1, 1, 1]);
      assert.equal((await db.query<{ user_id: string }>('select user_id from second_look_exposures')).rows[0].user_id, USER_A);
      assert.equal((await persist(db, USER_B, 'attacker-exposure-operation')).rows[0].value.length, 1);
    });
    await t.test('empty selection and old resolver/writer remain compatible with additive migration', async () => {
      await reset(); await persist(db, USER_A, 'empty-selection-operation', []); assert.deepEqual(await counts(), [1, 0, 0]);
      await db.query("insert into review_events(user_id,request_id,canonical_study_type,modality,body_region) values($1,'old-writer-operation','ct_abdomen','ct','abdomen') on conflict(request_id) do nothing", [USER_A]);
      await persist(db, USER_A, 'old-writer-operation'); assert.deepEqual(await counts(), [2, 1, 1]);
    });
    await t.test('service-role invoker requires existing table powers but receives no elevated function owner rights', async () => {
      await reset(); await db.exec('grant select,insert,update on review_events,second_look_exposures,second_look_user_utility_state to service_role; set role service_role');
      try { await persist(db); } finally { await db.exec('reset role'); }
      assert.deepEqual(await counts(), [1, 1, 1]);
    });
    await t.test('commit response lost, process restart, and retry recover the exact owned IDs', async () => {
      await reset(); const committed = (await persist(db)).rows[0].value;
      // The caller discards a successful response; no rollback or provider replay is inferred.
      await db.close();
      try {
        for (let attempt = 0; attempt < 2; attempt++) {
          const child = spawnSync(process.execPath, ['--import', resolve('tests/migration/helpers/offline-preload.mjs'), 'tests/migration/helpers/transaction-restart.mjs', directory], {
            input: JSON.stringify({ user: USER_A, operation: 'synthetic-operation', rows: [exposure()], seen: SEEN }),
            env: { ...Object.fromEntries(['PATH', 'HOME', 'TMPDIR', 'TEMP', 'TMP'].filter(key => process.env[key]).map(key => [key, process.env[key]])), NODE_ENV: 'test', MOCK_AI: 'true' }, encoding: 'utf8', timeout: 10000,
          });
          assert.equal(child.status, 0, child.stderr); assert.deepEqual(JSON.parse(child.stdout), committed);
        }
      } finally { db = new PGlite(directory); }
      assert.deepEqual((await persist(db)).rows[0].value, committed);
      assert.deepEqual(await counts(), [1, 1, 1]);
      assert.notEqual((await persist(db, USER_B)).rows[0].value[0].id, committed[0].id);
    });
    await t.test('synthetic SQL execution measurements are recorded without live latency claims', async () => {
      const samples = [];
      for (let n = 0; n < 10; n++) { const start = performance.now(); await persist(db, USER_A, 'timing-operation-' + n, [exposure(), exposure(CONCEPT_B, 2)]); samples.push(performance.now() - start); }
      await writeFile('/tmp/task4c2-sql-timing.json', JSON.stringify({ environment: 'isolated local PGlite; two exposures; no network', samplesMs: samples }, null, 2));
    });
  } finally { await db.close(); await rm(directory, { recursive: true, force: true }); }
});
