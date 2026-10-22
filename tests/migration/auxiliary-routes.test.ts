import test, { after, afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { RouteHarness, USER_A, USER_B, EXPOSURE, requireLocal } from './helpers/route-harness';
const h = new RouteHarness().install();
beforeEach(() => { h.member(); h.failures.clear(); h.tables.allowed_users[0].can_manage_second_look_catalog = false; h.tables.allowed_users[0].can_manage_radiopaedia = false; });
afterEach(() => h.flush());
after(() => h.close());

test('all auxiliary clinical endpoints reject unauthenticated users before privileged operations', async () => {
  const operations = [['radiographics/search', 'POST'], ['feedback', 'POST'], ['analytics/events', 'POST'], ['saved-topics', 'GET'], ['saved-articles', 'GET'], ['radiopaedia-mappings', 'PATCH'], ['developer/database', 'PATCH'], ['developer/second-look', 'DELETE']];
  const before = h.calls.length;
  h.identity = null;
  for (const [name, method] of operations) assert.equal((await h.call(name, method === 'GET' ? undefined : {}, method)).status, 401);
  assert.equal(h.calls.length, before);
});

test('saved topics preserve GET/POST/DELETE contract, verified owner, strict payload and stable deduplication key', async () => {
  const payload = { topicKey: 'migration_saved_topic', title: 'Generic synthetic title', description: 'Generic synthetic teaching description.', iconKey: null };
  assert.equal((await h.call('saved-topics', payload)).status, 200);
  await h.call('saved-topics', payload);
  assert.equal(h.tables.saved_topics.length, 1);
  assert.equal(h.tables.saved_topics[0].user_id, USER_A);
  assert.equal((await h.call('saved-topics', { ...payload, userId: USER_B })).status, 400);
  h.member(USER_B);
  assert.deepEqual((await (await h.call('saved-topics', undefined, 'GET')).json()).topics, []);
  await h.call('saved-topics', { topicKey: payload.topicKey }, 'DELETE');
  assert.equal(h.tables.saved_topics.length, 1);
  h.member(); await h.call('saved-topics', { topicKey: payload.topicKey }, 'DELETE');
  assert.equal(h.tables.saved_topics.length, 0);
});

test('Becqi topic saves resolve canonical metadata rather than caller prose', async () => {
  assert.equal((await h.call('saved-topics', { topicKey: 'cirrhosis', source: 'becqi' })).status, 200);
  assert.equal(h.tables.saved_topics[0].source, 'becqi');
  assert.equal((await h.call('saved-topics', { topicKey: 'cirrhosis', source: 'becqi', description: 'Caller prose' })).status, 400);
});

test('catalog article saves verify IDs, ignore client prose, deduplicate, and isolate deletion by owner', async () => {
  const article = '00000000-0000-4000-8000-000000000004';
  h.tables.radiographics_articles.push({ id: article });
  const payload = { sourceType: 'radiographics', sourceId: article, title: 'UNTRUSTED_SAVE_TEXT', summary: 'UNTRUSTED_SAVE_TEXT' };
  assert.equal((await h.call('saved-articles', payload)).status, 200); await h.call('saved-articles', payload);
  assert.equal(h.tables.saved_articles.length, 1); assert.doesNotMatch(JSON.stringify(h.tables.saved_articles), /UNTRUSTED_SAVE_TEXT/);
  h.member(USER_B);
  assert.deepEqual(await (await h.call('saved-articles', undefined, 'GET')).json(), { articleKeys: [] });
  await h.call('saved-articles', { sourceType: 'radiographics', sourceId: article }, 'DELETE'); assert.equal(h.tables.saved_articles.length, 1);
  h.member(); await h.call('saved-articles', { sourceType: 'radiographics', sourceId: article }, 'DELETE'); assert.equal(h.tables.saved_articles.length, 0);
  assert.equal((await h.call('saved-articles', { sourceType: 'radiographics', sourceId: 'unknown' })).status, 400);
});

test('ordinary saved metadata currently accepts bounded free text; document rather than falsely certify PHI removal', async () => {
  const response = await h.call('saved-articles', { sourceType: 'acr', sourceId: 'synthetic-reference', title: 'SYNTHETIC_FREE_TEXT', summary: 'SYNTHETIC_FREE_TEXT', publicationYear: null, url: 'https://acsearch.acr.org/docs/70546/Narrative/' });
  assert.equal(response.status, 200);
  assert.equal(h.tables.saved_articles.at(-1)!.external_summary, 'SYNTHETIC_FREE_TEXT');
});

test('feedback forwards verified identity to ownership-checking RPC; RPC denial is sanitized', async () => {
  let params: any;
  h.rpc = (name, body) => { assert.equal(name, 'record_second_look_feedback'); params = body; throw new Error('Synthetic ownership denial'); };
  const response = await h.call('feedback', { exposureId: EXPOSURE, clientEventId: crypto.randomUUID(), feedback: 'useful' });
  assert.equal(params.p_user_id, USER_A); assert.equal(params.p_exposure_id, EXPOSURE);
  assert.equal(response.status, 400); assert.deepEqual(await response.json(), { ok: false, error: 'Feedback was not recorded.' });
  h.rpc = (_name, body) => { params = body; return null; };
  assert.deepEqual(await (await h.call('feedback', { exposureId: EXPOSURE, clientEventId: crypto.randomUUID(), feedback: 'useful' })).json(), { ok: true, persisted: true });
});

test('interaction route validates exposure ownership, deduplicates event UUIDs, and rejects report fields', async () => {
  h.tables.second_look_exposures.push({ id: EXPOSURE, user_id: USER_B });
  const payload = { id: crypto.randomUUID(), action: 'edits_view', exposureId: EXPOSURE };
  assert.equal((await h.call('analytics/events', payload)).status, 400);
  h.member(USER_B);
  assert.equal((await h.call('analytics/events', payload)).status, 200); await h.call('analytics/events', payload);
  assert.equal(h.tables.member_interactions.length, 1); assert.equal(h.tables.member_interactions[0].user_id, USER_B);
  assert.equal((await h.call('analytics/events', { ...payload, report: 'Synthetic private prose' })).status, 400);
});

test('mapping permission is independent of developer privilege and applies verified actor', async () => {
  const mapping = '00000000-0000-4000-8000-000000000005';
  h.tables.radiopaedia_topic_mappings.push({ id: mapping, status: 'candidate', radiopaedia_url: 'https://radiopaedia.org/articles/cirrhosis' });
  assert.equal((await h.call('radiopaedia-mappings', { action: 'verify', mappingId: mapping }, 'PATCH')).status, 403);
  h.tables.allowed_users[0].can_manage_radiopaedia = true;
  const response = await h.call('radiopaedia-mappings', { action: 'verify', mappingId: mapping }, 'PATCH');
  assert.equal(response.status, 200); assert.equal((await response.json()).mapping.status, 'verified');
  assert.equal(h.tables.radiopaedia_topic_mappings.at(-1)!.verified_by, USER_A);
});

test('real developer handlers reject members; current same-origin check blocks future Azure browser origin', async () => {
  assert.equal((await h.call('developer/database', {}, 'PATCH')).status, 403);
  assert.equal((await h.call('developer/second-look', {}, 'PATCH')).status, 403);
  h.tables.allowed_users[0].can_manage_second_look_catalog = true;
  assert.equal((await h.call('developer/database', {}, 'PATCH', { Origin: 'https://different-frontend.invalid' })).status, 403);
  const mapping = { action: 'mapping_verify', id: crypto.randomUUID(), expectedUpdated: '2026-01-01T00:00:00.000Z' };
  assert.equal((await h.call('developer/database', mapping, 'PATCH', { Origin: 'https://frontend.invalid' })).status, 403);
  // A valid developer with non-mapping input reaches validation instead of a role rejection.
  assert.equal((await h.call('developer/database', {}, 'PATCH', { Origin: 'https://frontend.invalid' })).status, 400);
});

test('search route sends query to existing embedding provider, returns catalog readings and retains empty-result fallback', async () => {
  const client = requireLocal('./lib/ai/client.ts').getOpenAIClient(); const original = client.embeddings.create; const calls: any[] = [];
  client.embeddings.create = async (params: any) => { calls.push(params); return { model: params.model, data: [{ embedding: Array(1536).fill(0) }], usage: { prompt_tokens: 2, total_tokens: 2 } }; };
  h.tables.radiographics_articles.push({ id: EXPOSURE, enrichment_status: 'complete', embedding_status: 'complete', abstract: 'Generic synthetic abstract.' });
  h.rpc = name => { assert.equal(name, 'search_radiographics_articles'); return [{ article_id: EXPOSURE, title: 'Synthetic literature', authors: [], publication_date: '2020-01-01', doi: null, rsna_url: 'https://example.invalid/article', summary: 'Generic summary', matched_concepts: [], relevance_score: 1, semantic_score: 1, concept_score: 1 }]; };
  try {
    const response = await h.call('radiographics/search', { query: 'Synthetic renal topic' });
    assert.equal(response.status, 200); assert.equal((await response.json()).results[0].id, EXPOSURE);
    assert.equal(calls[0].input, 'Synthetic renal topic'); assert.equal(calls[0].model, 'text-embedding-3-small'); assert.equal(calls[0].dimensions, 1536);
    assert.equal((await h.call('radiographics/search', { query: 'x' })).status, 400);
    h.failures.add('radiographics_articles');
    assert.deepEqual(await (await h.call('radiographics/search', { query: 'Valid query' })).json(), { results: [] });
  } finally { client.embeddings.create = original; }
});
