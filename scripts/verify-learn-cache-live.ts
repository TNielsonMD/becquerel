/** Opt-in live verification. Persists generic canonical learning content only. */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createClient } from '@supabase/supabase-js';
import { resolveLearnTopics } from '../lib/learn/service';
import { getOpenAIClient, useMockAI } from '../lib/ai/client';
import { SEED_TOPICS } from '../lib/learn/seedRepository';
import { CanonicalTopicSchema } from '../lib/ai/schemas/learn';
import { trackRequest } from '../lib/member-analytics/tracking';
import { context } from '../lib/member-analytics/context';
import { costFor } from '../lib/member-analytics/metrics';
import type { AnalyticsData, ApiRequest } from '../lib/member-analytics/types';

const execute = promisify(execFile);
async function main() {
  assert.equal(process.env.LEARN_CACHE_LIVE_VERIFY, 'true', 'Set LEARN_CACHE_LIVE_VERIFY=true to authorize live verification.');
  assert.equal(useMockAI(), false, 'Live verification requires the existing real model configuration.');
  const mode = process.argv[2];
  if (mode === 'generate' || mode === 'durable' || mode === 'seed') {
    const key = process.env.LEARN_CACHE_VERIFY_TOPIC!;
    let requestId: string | null = null, durableReads = 0, attempts = 0, usageCount = 0;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input, init) => {
      const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
      if (url.origin === new URL(process.env.SUPABASE_URL!).origin) {
        if (url.pathname === '/rest/v1/knowledge_topics' && (!init?.method || init.method === 'GET')) durableReads++;
        if (url.pathname === '/rest/v1/member_api_requests' && init?.method === 'POST') requestId = JSON.parse(String(init.body)).id;
      }
      return originalFetch(input, init);
    }) as typeof fetch;
    // A cache-hit worker must fail if it reaches the model, even accidentally.
    if (mode !== 'generate') getOpenAIClient().responses.parse = () => { throw new Error('A cache hit attempted a model call.'); };
    try {
      const response = await trackRequest(process.env.LEARN_CACHE_VERIFY_USER!, 'learn', async () => {
        const result = await resolveLearnTopics([key]);
        attempts = context.getStore()!.attempts;
        usageCount = context.getStore()!.usage.length;
        return Response.json({ cache: result.cache, topicKey: result.topics[0].topicKey });
      });
      assert.equal(response.status, 200);
      console.log(JSON.stringify({ pid: process.pid, requestId, durableReads, attempts, usageCount, ...await response.json() }));
    } finally { globalThis.fetch = originalFetch; }
    return;
  }

  const url = process.env.SUPABASE_URL!;
  const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: members, error: memberError } = await db.from('allowed_users').select('email,is_active,can_manage_second_look_catalog');
  if (memberError) throw memberError;
  const { data: accounts, error: accountError } = await db.auth.admin.listUsers({ perPage: 1000 });
  if (accountError) throw accountError;
  const account = (email: string) => accounts.users.find(u => u.email?.toLowerCase() === email);
  const developer = members!.find(m => m.is_active && m.can_manage_second_look_catalog && account(m.email));
  const regular = members!.find(m => m.is_active && !m.can_manage_second_look_catalog && account(m.email));
  assert.ok(developer && regular, 'Existing developer and normal beta accounts are required.');
  const candidates = ['renal_angiomyolipoma', 'adrenal_adenoma', 'hepatic_hemangioma'];
  const { data: cached, error: cacheError } = await db.from('knowledge_topics').select('topic_key').in('topic_key', candidates);
  if (cacheError) throw cacheError;
  const key = candidates.find(k => !Object.values(SEED_TOPICS).some(t => t.topicKey === k) && !cached.some(t => t.topic_key === k));
  assert.ok(key, 'All safe test topics are already cached; choose another canonical test topic before rerunning.');
  async function worker(workerMode: string, topicKey: string) {
    const { stdout } = await execute(process.execPath, ['--conditions=react-server', '--import', 'tsx', 'scripts/verify-learn-cache-live.ts', workerMode], {
      env: { ...process.env, LEARN_CACHE_VERIFY_TOPIC: topicKey, LEARN_CACHE_VERIFY_USER: account(developer!.email)!.id },
      timeout: 120000, maxBuffer: 10000,
    });
    return JSON.parse(stdout.trim()) as { pid: number; requestId: string; durableReads: number; attempts: number; usageCount: number; cache: { hits: number; misses: number }; topicKey: string };
  }
  async function ledger(requestId: string) {
    const { data: request, error } = await db.from('member_api_requests').select('*').eq('id', requestId).single();
    if (error) throw error;
    const { data: usage, error: usageError } = await db.from('member_model_usage').select('*').eq('request_id', requestId);
    if (usageError) throw usageError;
    assert.equal(request.outcome, 'success');
    return { request, usage, cost: costFor({ usage } as AnalyticsData, [request as ApiRequest]) };
  }

  const miss = await worker('generate', key);
  assert.deepEqual(miss.cache, { hits: 0, misses: 1 });
  assert.equal(miss.attempts, 1);
  assert.equal(miss.usageCount, 1);
  const { data: persisted, error: persistenceError } = await db.from('knowledge_topics').select('topic_key,title,content').eq('topic_key', key).single();
  if (persistenceError) throw persistenceError;
  CanonicalTopicSchema.strict().parse({ topicKey: persisted.topic_key, title: persisted.title, ...persisted.content });
  const missLedger = await ledger(miss.requestId);
  assert.equal(missLedger.request.model_calls, 1);
  assert.ok(missLedger.usage.length === 1 && missLedger.usage[0].input_tokens > 0);
  assert.ok(missLedger.cost.known > 0 && missLedger.cost.unknown === 0);
  console.log('PASS cache miss → real model generation → valid database persistence and priced analytics');

  const hit = await worker('durable', key);
  assert.notEqual(hit.pid, miss.pid);
  assert.deepEqual(hit.cache, { hits: 1, misses: 0 });
  assert.equal(hit.durableReads, 1);
  assert.equal(hit.attempts, 0);
  assert.equal(hit.usageCount, 0);
  const hitLedger = await ledger(hit.requestId);
  assert.equal(hitLedger.request.model_calls, 0);
  assert.equal(hitLedger.request.sdk_retries, 0);
  assert.equal(hitLedger.usage.length, 0);
  assert.equal(hitLedger.cost.known, 0);
  assert.equal(hitLedger.cost.unknown, 0);
  console.log('PASS fresh-process Supabase cache hit: zero model calls, zero tokens, $0 analytics cost');

  const seed = await worker('seed', 'cirrhosis');
  assert.deepEqual(seed.cache, { hits: 1, misses: 0 });
  assert.equal(seed.durableReads, 0);
  assert.equal(seed.attempts, 0);
  console.log('PASS built-in topic remains a process-memory hit without a database or model lookup');

  const { data: link, error: linkError } = await db.auth.admin.generateLink({ type: 'magiclink', email: regular.email });
  if (linkError) throw linkError;
  const normal = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: loginError } = await normal.auth.verifyOtp({ token_hash: link.properties.hashed_token, type: 'magiclink' });
  if (loginError) throw loginError;
  try {
    for (const operation of [
      () => normal.from('knowledge_topics').select('topic_key').limit(1),
      () => normal.from('knowledge_topics').insert({ topic_key: 'cache_access_probe', title: 'Generic access probe', content: {} }),
      () => normal.from('knowledge_topics').update({ title: persisted.title }).eq('topic_key', key),
      () => normal.from('knowledge_topics').delete().eq('topic_key', 'cache_access_probe'),
    ]) {
      const { error } = await operation();
      assert.equal(error?.code, '42501', 'Normal users must be denied direct cache access.');
    }
    const anon = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
    assert.equal((await anon.from('knowledge_topics').select('topic_key').limit(1)).error?.code, '42501');
    console.log('PASS normal-user select/insert/update/delete and anonymous reads denied');
  } finally { await normal.auth.signOut({ scope: 'local' }); }
  console.log(`Live cache verification complete for ${key}; only generic learning content and developer analytics were persisted.`);
}
main().catch(error => { console.error(error instanceof Error ? error.message : 'Live cache verification failed.'); process.exitCode = 1; });
