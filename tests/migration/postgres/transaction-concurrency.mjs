// Explicit staging gate, NOT loaded by the offline runner. No npm dependencies.
// Requires psql, a fresh dedicated local database, and local trust/peer credentials.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

if (process.argv[2] !== '--run-isolated-postgres' || process.env.PGHOST !== '127.0.0.1' || process.env.PGDATABASE !== 'becquerel_task4c2_test' || process.env.BECQUEREL_DISPOSABLE_PG !== 'yes') {
  throw new Error('Refusing connection: explicitly select --run-isolated-postgres, PGHOST=127.0.0.1 and empty PGDATABASE=becquerel_task4c2_test with BECQUEREL_DISPOSABLE_PG=yes.');
}
const env = { PATH: process.env.PATH, HOME: process.env.HOME, PGHOST: '127.0.0.1', PGDATABASE: 'becquerel_task4c2_test', PGSSLMODE: 'disable', PGPASSFILE: '/dev/null', PGSERVICEFILE: '/dev/null', PGCONNECT_TIMEOUT: '3', PGOPTIONS: '-c statement_timeout=15000 -c lock_timeout=12000' };
for (const key of ['PGPORT', 'PGUSER']) if (process.env[key]) {
  if (!/^[a-zA-Z0-9_-]+$/.test(process.env[key])) throw new Error('Invalid isolated database configuration.');
  env[key] = process.env[key];
}
const sessions = new Set();
function session(name) {
  const child = spawn('psql', ['-X', '-qAt', '-v', 'ON_ERROR_STOP=1'], { env: { ...env, PGAPPNAME: name }, stdio: ['pipe', 'pipe', 'pipe'] });
  let output = '', failure = '', ended = false;
  const observers = new Set();
  const changed = () => { for (const notify of observers) notify(); };
  child.stdout.on('data', chunk => { output += chunk; changed(); }); child.stderr.on('data', chunk => { failure += chunk; });
  const done = new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('exit', code => { ended = true; changed(); sessions.delete(child); code === 0 ? resolve(output.trim()) : reject(new Error('Isolated psql failed: ' + failure)); });
  });
  // Observe failures immediately, even while a barrier is waiting.
  void done.catch(() => {}); sessions.add(child);
  return {
    send(sql) { child.stdin.write(sql + '\n'); },
    finish(sql = '') { child.stdin.end(sql + '\n'); return done; },
    until(marker) { return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { observers.delete(check); reject(new Error('Isolated PostgreSQL barrier deadline exceeded.')); }, 10000);
      const check = () => { if (output.includes(marker) || ended) { clearTimeout(timer); observers.delete(check); output.includes(marker) ? resolve() : reject(new Error('Isolated PostgreSQL session ended before barrier.')); } };
      observers.add(check); check();
    }); },
    done,
  };
}
async function query(sql) { const s = session('task4c2_supervisor'); return s.finish(sql); }
async function blocked(name) {
  const until = Date.now() + 10000;
  while (Date.now() < until) {
    if (await query(`select count(*) from pg_stat_activity where application_name='${name}' and wait_event_type='Lock';`) === '1') return;
  }
  throw new Error('Expected PostgreSQL lock wait was not observed.');
}
const a = '00000000-0000-4000-8000-000000000001', b = '00000000-0000-4000-8000-000000000002';
const c = '10000000-0000-4000-8000-000000000001', d = '10000000-0000-4000-8000-000000000002';
function persist(user, op, two = false, reverse = false) {
  const items = (two ? [c,d] : [c]).map((concept, index) => ({ id: randomUUID(), second_look_concept_id: concept, context_scope: 'ct|abdomen|mass', feedback_key: 'mass__synthetic_check', finding_key: 'mass', canonical_study_type: 'ct_abdomen', modality: 'ct', body_region: 'abdomen', context_tags: [], severity: 'high', confidence: 'possible', model_rank: index + 1, display_rank: index + 1, source: 'model_generated', shown_at: '2026-10-21T12:00:00Z', utility_state: 'unrated' }));
  if (reverse) items.reverse();
  const rows = JSON.stringify(items);
  return `select persist_second_look_review('${user}','${op}','ct_abdomen','ct','abdomen','{}','${rows}'::jsonb,'2026-10-21T12:00:00Z');`;
}
async function counts() { return query('select (select count(*) from review_events)||\',\'||(select count(*) from second_look_exposures)||\',\'||(select count(*) from second_look_user_utility_state);'); }
const reset = () => query('truncate review_events,second_look_exposures,second_look_user_utility_state cascade;');
try {
  assert.equal(await query("select current_database();"), 'becquerel_task4c2_test');
  assert.equal(await query("select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public';"), '0', 'Dedicated database must be empty; no application objects will be overwritten.');
  await query(`do $$ begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if; if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if; if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role bypassrls; end if; end $$;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create table allowed_users(id uuid primary key,email text,first_name text,last_name text,is_active boolean);
    create table second_look_feedback(id uuid primary key,user_id uuid,surface text,feedback_key text,finding_key text,association_key text,study_tags text[],priority text,feedback text,shown_at timestamptz,feedback_at timestamptz);`);
  for (const name of ['20261003120000_second_look_phase1.sql', '20261021150000_review_operation_identity.sql', '20261021160000_second_look_atomic_persistence.sql']) await query(await readFile('supabase/migrations/' + name, 'utf8'));
  await query(`insert into auth.users values('${a}'),('${b}'); insert into second_look_concepts(id,concept_key,display_name,default_severity) values('${c}','synthetic_check','Synthetic check','high'),('${d}','synthetic_second','Synthetic second','high');`);
  for (const [name, secondUser, commit, secondOp, expected] of [
    ['same_user', a, true, 'same-operation', '1,1,1'],
    ['cross_user', b, true, 'same-operation', '2,2,2'],
    ['rollback_winner', a, false, 'same-operation', '1,1,1'],
    ['shared_utility', a, true, 'different-operation', '2,4,2'],
  ]) {
    await reset(); const gate = session('task4c2_gate'); gate.send('select pg_advisory_lock(74002);\n\\echo GATE_READY'); await gate.until('GATE_READY');
    const first = session('task4c2_first'); first.send('begin;\n' + persist(a, 'same-operation', name === 'shared_utility') + '\n\\echo FIRST_WRITTEN\nselect pg_advisory_lock(74002);'); await first.until('FIRST_WRITTEN');
    const second = session('task4c2_second'); const secondDone = second.finish('begin;\n' + persist(secondUser, secondOp, name === 'shared_utility', true) + '\ncommit;');
    await blocked('task4c2_second');
    const firstDone = first.finish(commit ? 'commit;' : 'rollback;'); await gate.finish('select pg_advisory_unlock(74002);');
    const [firstOutput, secondOutput] = await Promise.all([firstDone, secondDone]);
    const receipt = text => JSON.parse(text.split('\n').find(line => line.startsWith('[')));
    if (name === 'same_user') assert.deepEqual(receipt(firstOutput), receipt(secondOutput));
    else assert.notDeepEqual(receipt(firstOutput), receipt(secondOutput));
    assert.equal(await query('select count(*) from second_look_exposures e join review_events r on r.id=e.review_event_id where e.user_id<>r.user_id;'), '0');
    assert.equal(await counts(), expected); console.log(name + ': pass (independent sessions; observed lock wait)');
  }
  await reset(); const discarded = await query(persist(a, 'lost-response-operation')); assert.ok(discarded);
  const retry = await query(persist(a, 'lost-response-operation')); assert.equal(retry, discarded); assert.equal(await counts(), '1,1,1');
  console.log('commit response discarded, new-session retry: pass');
  await reset();
  await query("create function synthetic_cancel_gate() returns trigger language plpgsql as $$ begin perform pg_advisory_lock(74003); return new; end $$; create trigger synthetic_cancel after insert on second_look_user_utility_state for each row execute function synthetic_cancel_gate();");
  const gate = session('task4c2_cancel_gate'); gate.send('select pg_advisory_lock(74003);\n\\echo CANCEL_GATE_READY'); await gate.until('CANCEL_GATE_READY');
  const target = session('task4c2_cancel_target'); const outcome = target.finish(persist(a, 'cancelled-operation')).then(() => false, () => true);
  await blocked('task4c2_cancel_target');
  assert.equal(await query("select pg_cancel_backend(pid) from pg_stat_activity where application_name='task4c2_cancel_target';"), 't');
  assert.equal(await outcome, true); await gate.finish('select pg_advisory_unlock(74003);'); assert.equal(await counts(), '0,0,0');
  await query('drop trigger synthetic_cancel on second_look_user_utility_state; drop function synthetic_cancel_gate();');
  await query(persist(a, 'cancelled-operation')); assert.equal(await counts(), '1,1,1');
  console.log('real PostgreSQL statement cancellation / rollback / retry: pass');
} finally {
  // Close local test clients; PostgreSQL rolls back any uncommitted sessions.
  for (const child of sessions) child.kill('SIGTERM');
}
