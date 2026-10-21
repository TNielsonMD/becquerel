import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { USER_A, USER_B, EXPOSURE } from './helpers/route-harness';

test('actual Phase I SQL enforces feedback owner, event/exposure uniqueness, RLS and privileged RPC access', { timeout: 15000 }, async () => {
  const db = new PGlite();
  try {
    // Minimal synthetic prerequisite schema. This is not a replay of production Supabase.
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      create table public.allowed_users(id uuid primary key,email text,first_name text,last_name text,is_active boolean);
      create table public.second_look_feedback(id uuid primary key,user_id uuid,surface text,feedback_key text,finding_key text,association_key text,study_tags text[],priority text,feedback text,shown_at timestamptz,feedback_at timestamptz);
    `);
    await db.exec(await readFile('supabase/migrations/20261003120000_second_look_phase1.sql', 'utf8'));
    await db.query('insert into auth.users(id) values($1),($2)', [USER_A, USER_B]);
    const concept = '00000000-0000-4000-8000-000000000006';
    const review = '00000000-0000-4000-8000-000000000007';
    const event = '00000000-0000-4000-8000-000000000008';
    await db.query(`insert into second_look_concepts(id,concept_key,display_name,default_severity) values($1,'synthetic_check','Synthetic check','high')`, [concept]);
    await db.query(`insert into review_events(id,user_id,request_id,canonical_study_type,modality,body_region) values($1,$2,'synthetic-review-id','ct_abdomen','ct','abdomen')`, [review, USER_A]);
    await assert.rejects(db.query(`insert into review_events(id,user_id,request_id,canonical_study_type,modality,body_region) values($1,$2,'synthetic-review-id','ct_abdomen','ct','abdomen')`, [crypto.randomUUID(), USER_B]), /unique constraint/);
    // These writes are independent statements, not a route-wide transaction.
    assert.equal((await db.query('select * from review_events')).rows.length, 1);
    assert.equal((await db.query('select * from second_look_exposures')).rows.length, 0);
    const exposureSql = `insert into second_look_exposures(id,review_event_id,user_id,second_look_concept_id,context_scope,feedback_key,finding_key,canonical_study_type,modality,body_region,severity,confidence,model_rank,display_rank) values($1,$2,$3,$4,'ct|abdomen|mass','mass__synthetic_check','mass','ct_abdomen','ct','abdomen','high','possible',1,1)`;
    await db.query(exposureSql, [EXPOSURE, review, USER_A, concept]);
    await assert.rejects(db.query(exposureSql, [crypto.randomUUID(), review, USER_A, concept]), /unique constraint/);
    const feedback = (user: string, eventId = event, value = 'useful') => db.query('select record_second_look_feedback($1,$2,$3,$4)', [user, EXPOSURE, eventId, value]);
    await assert.rejects(feedback(USER_B), /exposure not found/);
    await feedback(USER_A); await feedback(USER_A);
    assert.equal((await db.query<{ n: number }>('select count(*)::integer n from second_look_feedback_events')).rows[0].n, 1);
    assert.equal((await db.query<{ utility_state: string }>('select utility_state from second_look_user_utility_state')).rows[0].utility_state, 'useful');
    await feedback(USER_A, crypto.randomUUID(), 'not_useful');
    assert.equal((await db.query<{ utility_state: string }>('select utility_state from second_look_user_utility_state')).rows[0].utility_state, 'not_useful');
    await assert.rejects(feedback(USER_A, crypto.randomUUID(), 'checked'), /Unsupported Phase I/);
    // Supabase table grants are platform prerequisites; explicitly emulate SELECT only.
    await db.exec('grant usage on schema auth to authenticated; grant select on second_look_exposures to authenticated; set role authenticated;');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [USER_B]);
    assert.equal((await db.query('select * from second_look_exposures')).rows.length, 0);
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [USER_A]);
    assert.equal((await db.query('select * from second_look_exposures')).rows.length, 1);
    await assert.rejects(feedback(USER_A), /permission denied/);
    await db.exec('reset role; set role anon;');
    await assert.rejects(feedback(USER_A), /permission denied/);
  } finally { await db.close(); }
});
