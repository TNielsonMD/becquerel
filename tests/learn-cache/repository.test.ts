import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getCanonicalTopics, saveCanonicalTopics } from '../../lib/learn/topicRepository';
import { createLearnResolver } from '../../lib/learn/service';
import { context } from '../../lib/member-analytics/context';

const topic = (topicKey: string) => ({ topicKey, title: 'Generic learning topic', associations: ['Generic association'], imagingPearls: ['Generic pearl'], mimics: [], managementImplications: [], boardPearl: null });

test('durable cache migration matches the existing table and restricts browser access', () => {
  const base = readFileSync('supabase/schema.sql', 'utf8');
  const migration = readFileSync('supabase/migrations/20261004130000_durable_learn_cache.sql', 'utf8');
  const columns = (sql: string) => sql.match(/create table if not exists (?:public\.)?knowledge_topics\s*\(([\s\S]*?)\);/)![1].trim();
  assert.equal(columns(migration), columns(base));
  assert.match(migration, /knowledge_topics enable row level security/);
  assert.match(migration, /revoke all on public\.knowledge_topics from public, anon, authenticated/);
  assert.match(migration, /grant all on public\.knowledge_topics to service_role/);
  assert.doesNotMatch(migration, /(?:create|drop|alter) policy/i);
});

test('repository preserves memory → durable → generation order and failure fallback', async () => {
  const original = { fetch: globalThis.fetch, url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SERVICE_ROLE_KEY };
  process.env.SUPABASE_URL = 'https://learn-cache-test.invalid';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only-server-key';
  const calls: { method: string; body: unknown }[] = [];
  const stored = new Map<string, ReturnType<typeof topic>>();
  stored.set('durable_cache_verification', topic('durable_cache_verification'));
  let unavailable = false, generated = 0;
  globalThis.fetch = (async (_input, init) => {
    calls.push({ method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : null });
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer test-only-server-key');
    if (unavailable) return Response.json({}, { status: 503 });
    if (init?.method === 'POST') {
      for (const row of JSON.parse(String(init.body))) stored.set(row.topic_key, { topicKey: row.topic_key, title: row.title, ...row.content });
      return new Response(null, { status: 201 });
    }
    return Response.json([...stored.values()].map(({ topicKey, title, ...content }) => ({ topic_key: topicKey, title, content })));
  }) as typeof fetch;
  const resolve = createLearnResolver({ lookup: getCanonicalTopics, save: saveCanonicalTopics, async generate(d) { generated++; return topic(d.topicKey); } });
  try {
    const state = { usage: [], attempts: 0 };
    const hit = await context.run(state, () => resolve(['durable_cache_verification']));
    assert.deepEqual(hit.cache, { hits: 1, misses: 0 });
    assert.equal(generated, 0);
    assert.deepEqual(state, { usage: [], attempts: 0 });
    assert.equal(calls.length, 1);
    await resolve(['durable_cache_verification']);
    assert.equal(calls.length, 1, 'A durable hit must populate process memory.');
    const beforeSeed = calls.length;
    assert.equal((await resolve(['cirrhosis'])).cache.hits, 1);
    assert.equal(calls.length, beforeSeed, 'Built-in topics must remain memory-only hits.');
    const miss = await resolve(['new_cache_verification']);
    assert.deepEqual(miss.cache, { hits: 0, misses: 1 });
    assert.equal(generated, 1);
    assert.ok(stored.has('new_cache_verification'));
    const saved = calls.find(c => c.method === 'POST')!.body as Record<string, unknown>[];
    assert.deepEqual(Object.keys(saved[0]).sort(), ['content', 'title', 'topic_key', 'updated_at']);
    const beforeMemory = calls.length;
    await resolve(['new_cache_verification']);
    assert.equal(calls.length, beforeMemory);
    unavailable = true;
    assert.equal((await resolve(['outage_cache_verification'])).cache.misses, 1);
    assert.equal(generated, 2, 'Repository failure must preserve generation fallback.');
    const beforeFallback = calls.length;
    await resolve(['outage_cache_verification']);
    assert.equal(calls.length, beforeFallback, 'Failed persistence must retain the process cache.');
  } finally {
    globalThis.fetch = original.fetch;
    for (const [key, value] of Object.entries({ SUPABASE_URL: original.url, SUPABASE_SERVICE_ROLE_KEY: original.key })) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});
