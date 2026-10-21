import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { USER_A, USER_B } from './helpers/route-harness';
// Historical migration SQL, no production connection and no new schema migration.
test('Actual Library SQL preserves uniqueness, joins, owner filters and existing RLS', { timeout: 30000 }, async () => {
  const db = new PGlite();
  const sql = (name: string) => readFileSync('supabase/migrations/' + name, 'utf8');
  try {
    await db.exec(`create schema auth; create role authenticated; create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.user_id', true), '')::uuid $$; create table auth.users(id uuid primary key); create table radiographics_articles(id uuid primary key,title text,generated_summary text,publication_year integer,rsna_url text);`);
    const base = sql('20260930130000_base_persistence.sql'); await db.exec(base.slice(base.indexOf('create table if not exists public.saved_topics'), base.indexOf('-- One row represents')));
    await db.exec(sql('20261002160000_profile_library.sql'));
    await db.exec(sql('20261005100000_becqi.sql').slice(sql('20261005100000_becqi.sql').indexOf('alter table public.saved_articles drop constraint')));
    await db.exec(`grant usage on schema auth,public to authenticated; grant select,insert,delete,update on saved_articles,saved_topics to authenticated; insert into auth.users values ('${USER_A}'),('${USER_B}');`);
    for (const user of [USER_A, USER_B]) {
      for (let i = 0; i < 2; i++) await db.query(`insert into saved_topics(user_id,topic_key,title,description) values($1,'cirrhosis','Synthetic','Synthetic description') on conflict(user_id,topic_key) do update set title=excluded.title`, [user]);
      await db.query(`insert into saved_articles(user_id,source_type,source_id,external_title,external_url,external_doi,external_journal) values($1,'paper','12345','Synthetic','https://pubmed.ncbi.nlm.nih.gov/12345/','10.synthetic/test','Synthetic Journal') on conflict(user_id,source_type,source_id) do update set external_title=excluded.external_title`, [user]);
    }
    assert.equal((await db.query('select * from saved_topics')).rows.length, 2);
    assert.equal((await db.query('select * from saved_articles')).rows.length, 2);
    const catalog = '00000000-0000-4000-8000-000000000099'; await db.query('insert into radiographics_articles values($1,$2,$3,2024,$4)', [catalog, 'Catalog title', 'Full synthetic catalog summary', 'https://pubs.rsna.org/synthetic']);
    await db.query(`insert into saved_articles(user_id,source_type,source_id,radiographics_article_id) values($1,'radiographics',$2::text,$2::uuid)`, [USER_A, catalog]);
    const result = await db.query<{ title: string }>('select r.title from saved_articles s join radiographics_articles r on r.id=s.radiographics_article_id where s.user_id=$1 order by s.created_at desc', [USER_A]); assert.equal(result.rows[0].title, 'Catalog title');
    await assert.rejects(db.query(`insert into saved_articles(user_id,source_type,source_id,radiographics_article_id) values($1,'radiographics','bad',$2)`, [USER_A, '00000000-0000-4000-8000-000000000088']), /foreign key/);
    await db.exec(`set role authenticated; set test.user_id='${USER_B}';`);
    const own = await db.query<{ user_id: string }>('select user_id from saved_articles'); assert.equal(own.rows.length, 1); assert.equal(own.rows[0].user_id, USER_B);
    await db.query('delete from saved_articles where user_id=$1', [USER_A]); assert.equal((await db.query('select * from saved_articles')).rows.length, 1);
    await assert.rejects(db.query(`insert into saved_articles(user_id,source_type,source_id,external_title,external_url) values($1,'paper','forged','Forged','https://pubmed.ncbi.nlm.nih.gov/')`, [USER_A]), /row-level security/);
    await db.exec('reset role'); assert.equal((await db.query('select * from saved_articles where user_id=$1', [USER_A])).rows.length, 2);
  } finally { await db.close(); }
});
