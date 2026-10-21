import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { USER_A, USER_B } from './route-harness';
export const CONCEPT_A = '10000000-0000-4000-8000-000000000001';
export const CONCEPT_B = '10000000-0000-4000-8000-000000000002';
export const SEEN = '2026-10-21T12:00:00.000Z';
export async function initializeSecondLookDatabase(db: PGlite) {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create table allowed_users(id uuid primary key,email text,first_name text,last_name text,is_active boolean);
    create table second_look_feedback(id uuid primary key,user_id uuid,surface text,feedback_key text,finding_key text,association_key text,study_tags text[],priority text,feedback text,shown_at timestamptz,feedback_at timestamptz);
  `);
  for (const path of ['20261003120000_second_look_phase1.sql', '20261021150000_review_operation_identity.sql', '20261021160000_second_look_atomic_persistence.sql']) await db.exec(await readFile('supabase/migrations/' + path, 'utf8'));
  await db.query('insert into auth.users values($1),($2)', [USER_A, USER_B]);
  await db.query("insert into second_look_concepts(id,concept_key,display_name,default_severity) values($1,'synthetic_first','Synthetic first','high'),($2,'synthetic_second','Synthetic second','high')", [CONCEPT_A, CONCEPT_B]);
}
export function exposure(concept = CONCEPT_A, rank = 1) {
  return { id: crypto.randomUUID(), second_look_concept_id: concept, context_scope: 'ct|abdomen|mass', feedback_key: 'mass__synthetic_check', finding_key: 'mass', canonical_study_type: 'ct_abdomen', modality: 'ct', body_region: 'abdomen', context_tags: [], severity: 'high', confidence: 'possible', model_rank: rank, display_rank: rank, source: 'model_generated', shown_at: SEEN, utility_state: 'unrated' };
}
export function persist(db: PGlite, user = USER_A, operation = 'synthetic-operation', rows = [exposure()]) {
  return db.query<{ value: { id: string; second_look_concept_id: string; context_scope: string }[] }>("select persist_second_look_review($1,$2,'ct_abdomen','ct','abdomen','{}',$3::jsonb,$4::timestamptz) value", [user, operation, JSON.stringify(rows), SEEN]);
}
