import test, { after, afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { RouteHarness, REPORT, REVIEW, USER_A, requireLocal } from './helpers/route-harness';

const h = new RouteHarness().install();
const defaultProvider = h.provider;
const reviewInput = { report: REPORT, options: { secondLook: true, majorEditsOnly: true } };
const topic = (topicKey: string) => ({ topicKey, title: 'Synthetic reusable topic', associations: ['Generic association'], imagingPearls: ['Generic pearl'], mimics: [], managementImplications: [], boardPearl: null });
beforeEach(() => { h.member(); h.authError = false; h.failures.clear(); h.provider = defaultProvider; h.providerCalls = []; });
afterEach(() => h.flush());
after(() => h.close());

test('current primary routes export POST and JSON handlers validate real authorization before parsing', async () => {
  for (const name of ['review', 'impression', 'learn', 'becqi']) {
    assert.equal(typeof h.route(name).POST, 'function');
    assert.equal(h.route(name).GET, undefined); // Framework-generated 405 remains staging-only.
    h.identity = null;
    const response = await h.call(name, { invalid: true });
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: 'Authentication required.' });
  }
  assert.equal(h.providerCalls.length, 0);
});

test('real membership lookup rejects unapproved/deactivated users and observes changes next request', async () => {
  const allowed = h.tables.allowed_users[0];
  allowed.is_active = false;
  try {
    for (const name of ['review', 'impression', 'learn', 'becqi']) assert.equal((await h.call(name, {})).status, 403);
    allowed.is_active = true;
    assert.equal((await h.call('impression', { report: REPORT })).status, 200);
    assert.equal(h.tables.profiles[0].user_id, USER_A);
  } finally { allowed.is_active = true; }
});

test('unapproved identity, auth-service rejection and allowlist outage retain safe denial semantics', async () => {
  h.identity = { id: USER_A, email: 'unapproved@example.invalid' } as typeof h.identity;
  assert.equal((await h.call('review', reviewInput)).status, 403);
  h.member(); h.authError = true;
  assert.equal((await h.call('impression', { report: REPORT })).status, 401);
  h.authError = false; h.failures.add('allowed_users');
  const response = await h.call('learn', { topicKeys: ['cirrhosis'] });
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { error: 'Authorization is temporarily unavailable.' });
  assert.equal(h.providerCalls.length, 0);
});

test('Review executes unchanged preprocessing, provider parameters, edits, impression and descriptor contract', async () => {
  const { REVIEW_PROMPT } = requireLocal('./lib/ai/prompts/reviewPrompt.ts');
  const response = await h.call('review', { ...reviewInput, userId: 'untrusted-caller' });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('Content-Type')!, /^application\/json/);
  assert.equal(response.headers.get('Cache-Control'), 'no-store, max-age=0');
  const output = await response.json();
  assert.deepEqual(Object.keys(output).sort(), ['edits', 'impression', 'learnTopics', 'secondLook', 'studyTags']);
  assert.deepEqual(output.edits, REVIEW.edits.map((edit, index) => ({ ...edit, id: `edit-${index + 1}` })));
  assert.deepEqual(output.impression, REVIEW.impression);
  assert.deepEqual(output.learnTopics, REVIEW.learnTopics);
  assert.deepEqual(output.secondLook, []);
  assert.equal(h.providerCalls.length, 1);
  const call = h.providerCalls[0];
  assert.equal(call.model, 'synthetic-review');
  assert.deepEqual(call.reasoning, { effort: 'low' });
  assert.equal(call.store, false);
  assert.equal(call.input[0].content, REVIEW_PROMPT);
  assert.ok(call.input[1].content.includes(REPORT));
  assert.equal(call.text.format.name, 'radiology_review');
  assert.equal(call.stream, undefined);
  await h.flush();
  const ledger = h.tables.member_api_requests.at(-1)!;
  assert.equal(ledger.user_id, USER_A);
  assert.equal(ledger.feature, 'review');
  assert.equal(ledger.outcome, 'success');
  assert.equal(ledger.model_calls, 1);
  assert.equal(h.tables.member_model_usage.at(-1)!.output_tokens, 20);
  assert.doesNotMatch(JSON.stringify([ledger, h.tables.member_model_usage.at(-1)]), /SYNTHETIC_MIGRATION_CASE|renal lesion|untrusted-caller/);
});

test('Review persists Second Look concepts/events/exposures and reuses an existing trace operation', async () => {
  for (const table of ['second_look_concepts', 'second_look_concept_aliases', 'second_look_taxonomy_values', 'second_look_taxonomy_aliases', 'second_look_concept_applicability', 'second_look_user_utility_state', 'second_look_global_utility', 'review_events']) h.tables[table] = [];
  h.tables.second_look_taxonomy_values = ['modality', 'body_region'].map(dimension => ({ id: crypto.randomUUID(), dimension, key: 'other', display_name: 'Other', status: 'active', modality_id: null }));
  const suggestion = { feedbackKey: 'renal_mass__venous_extension', findingKey: 'renal_mass', associationKey: 'venous_extension', title: 'Check venous extension', reason: 'Synthetic image review prompt.', priority: 'high', confidence: 'needs_image_confirmation' };
  h.provider = async params => ({ ...(await defaultProvider(params)), output_parsed: { ...REVIEW, secondLook: [suggestion] } });
  const headers = { 'X-Becquerel-Trace-ID': 'synthetic-stable-review-operation' };
  const first = await h.call('review', reviewInput, 'POST', headers);
  const output = await first.json();
  assert.equal(first.status, 200);
  assert.equal(h.tables.review_events.length, 1);
  assert.equal(h.tables.second_look_exposures.length, 1);
  assert.equal(h.tables.second_look_concepts.length, 1);
  assert.equal(output.secondLook[0].feedbackId, h.tables.second_look_exposures[0].id);
  assert.equal(h.tables.second_look_exposures[0].user_id, USER_A);
  assert.equal(h.tables.second_look_exposures[0].review_event_id, h.tables.review_events[0].id);
  await h.flush();
  await (await h.call('review', reviewInput, 'POST', headers)).json();
  assert.equal(h.tables.review_events.length, 1);
  assert.equal(h.tables.second_look_exposures.length, 1);
  // Same trace avoids duplicate domain rows, not another model call or usage request.
  assert.equal(h.providerCalls.length, 2);
});

test('Second Look database failure keeps the clinical suggestion through real fail-open path', async () => {
  h.failures.add('second_look_concept_aliases');
  h.provider = async params => ({ ...(await defaultProvider(params)), output_parsed: { ...REVIEW, secondLook: [{ feedbackKey: 'mass__extension', findingKey: 'mass', associationKey: 'extension', title: 'Synthetic check', reason: 'Synthetic reason', priority: 'high', confidence: 'possible' }] } });
  const saved = console.error; const messages: unknown[][] = [];
  console.error = (...args) => { messages.push(args); };
  try {
    const response = await h.call('review', reviewInput);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).secondLook[0].title, 'Synthetic check');
    assert.equal(messages.length, 1);
    assert.ok(messages[0].length > 1, 'Baseline documents that this path logs the raw error object.');
  } finally { console.error = saved; }
});

test('Review validation/provider/schema failures preserve generic JSON 400 and failed ledger', async () => {
  for (const body of [{ ...reviewInput, report: 'short' }, { ...reviewInput, report: 'x'.repeat(100001) }, { report: REPORT }]) assert.equal((await h.call('review', body)).status, 400);
  assert.equal(h.providerCalls.length, 0);
  h.provider = async () => { throw new Error('SYNTHETIC_PRIVATE_PROVIDER_DETAIL'); };
  let response = await h.call('review', reviewInput);
  assert.deepEqual(await response.json(), { error: 'Review failed. The report was not stored.' });
  h.provider = async params => ({ ...(await defaultProvider(params)), output_parsed: { invalid: true } });
  response = await h.call('review', reviewInput);
  assert.equal(response.status, 400);
  await h.flush();
  assert.equal(h.tables.member_api_requests.at(-1)!.outcome, 'failed');
  assert.equal(h.tables.member_api_requests.at(-1)!.model_calls, 1);
});

test('Review preserves inclusive report bounds and disables Second Look without another model workflow', async () => {
  for (const report of ['x'.repeat(20), 'x'.repeat(100000)]) {
    const response = await h.call('review', { report, options: { secondLook: false, majorEditsOnly: false } });
    assert.equal(response.status, 200); assert.deepEqual((await response.json()).secondLook, []);
    assert.match(h.providerCalls.at(-1).input[1].content, /SECOND LOOK ENABLED: false/);
    assert.match(h.providerCalls.at(-1).input[1].content, /MAJOR EDITS ONLY: false/);
  }
  assert.equal(h.providerCalls.length, 2);
});

test('Impression uses its dedicated prompt/model/reasoning and preserves material reconciliation alerts', async () => {
  const { IMPRESSION_ONLY_PROMPT } = requireLocal('./lib/ai/prompts/impressionPrompt.ts');
  const result = { impression: ['Remaining supported synthetic finding.'], reconciliationAlerts: [{ category: 'material_internal_contradiction', message: 'Synthetic left/right conflict.' }] };
  h.provider = async params => ({ ...(await defaultProvider(params)), output_parsed: result });
  const response = await h.call('impression', { report: REPORT });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'no-store, max-age=0');
  assert.deepEqual(await response.json(), result);
  assert.equal(h.providerCalls.length, 1);
  const call = h.providerCalls[0];
  assert.equal(call.model, 'gpt-6.1-sol');
  assert.deepEqual(call.reasoning, { effort: 'medium' });
  assert.equal(call.store, false);
  assert.equal(call.input[0].content, IMPRESSION_ONLY_PROMPT);
  assert.equal(call.text.format.name, 'radiology_impression_only');
  assert.equal(call.stream, undefined);
});

test('Impression rejects extra input, oversize output and unsupported reconciliation categories', async () => {
  for (const body of [{ report: 'short' }, { report: REPORT, userId: USER_A }, { report: 'x'.repeat(100001) }]) assert.equal((await h.call('impression', body)).status, 400);
  for (const output of [
    { impression: Array(9).fill('Synthetic'), reconciliationAlerts: [] },
    { impression: [], reconciliationAlerts: Array(3).fill({ category: 'material_internal_contradiction', message: 'Synthetic' }) },
    { impression: [], reconciliationAlerts: [{ category: 'style', message: 'Synthetic' }] },
    { impression: [], reconciliationAlerts: [], edits: [] },
  ]) {
    h.provider = async params => ({ ...(await defaultProvider(params)), output_parsed: output });
    const response = await h.call('impression', { report: REPORT });
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: 'Impression generation failed. The report was not stored.' });
  }
});

test('JSON handlers parse valid JSON regardless of Content-Type; malformed JSON remains 400', async () => {
  const route = h.route('impression');
  const response = await route.POST(new Request('https://frontend.invalid/api/impression', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ report: REPORT }) }));
  assert.equal(response.status, 200); // Do not invent a current 415 contract.
  const invalid = await route.POST(new Request('https://frontend.invalid/api/impression', { method: 'POST', body: '{' }));
  assert.equal(invalid.status, 400);
});

test('Learn seeded cache and key-only strict input invoke no model', async () => {
  const response = await h.call('learn', { topicKeys: ['cirrhosis'] });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'no-store, max-age=0');
  const output = await response.json();
  assert.deepEqual(output.cache, { hits: 1, misses: 0 });
  assert.equal(output.topics[0].topicKey, 'cirrhosis');
  assert.ok(Array.isArray(output.suggestedReading));
  assert.equal(h.providerCalls.length, 0);
  for (const body of [{ topicKeys: [] }, { topicKeys: ['cirrhosis'], report: REPORT }, { topicKeys: ['123'] }]) assert.equal((await h.call('learn', body)).status, 400);
});

test('Learn missing topic generates canonical-only content once across concurrent same-process route calls', async () => {
  const key = 'migration_concurrent_topic';
  h.provider = async params => ({ ...(await defaultProvider(params)), output_parsed: { topics: [topic(key)] } });
  const responses = await Promise.all([h.call('learn', { topicKeys: [key] }), h.call('learn', { topicKeys: [key] })]);
  for (const response of responses) { assert.equal(response.status, 200); assert.equal((await response.json()).topics[0].topicKey, key); }
  assert.equal(h.providerCalls.length, 1);
  const call = h.providerCalls[0];
  assert.equal(call.model, 'synthetic-learn');
  assert.deepEqual(call.reasoning, { effort: 'low' });
  assert.equal(call.store, false);
  assert.equal(call.text.format.name, 'canonical_radiology_learning_topics');
  assert.doesNotMatch(JSON.stringify(call.input), /SYNTHETIC_MIGRATION_CASE/);
  assert.equal(h.tables.knowledge_topics.filter(t => t.topic_key === key).length, 1);
  assert.ok(h.tables.radiopaedia_topic_mappings.some(m => m.status === 'candidate'));
  assert.equal((await (await h.call('learn', { topicKeys: [key] })).json()).cache.hits, 1);
  assert.equal(h.providerCalls.length, 1);
});

test('Learn durable reads and failed durable writes preserve existing fallback; model failures remain 400', async () => {
  const cached = topic('migration_durable_topic');
  const { topicKey, title, ...content } = cached;
  h.tables.knowledge_topics.push({ topic_key: topicKey, title, content });
  assert.equal((await (await h.call('learn', { topicKeys: [topicKey] })).json()).cache.hits, 1);
  assert.equal(h.providerCalls.length, 0);
  h.failures.add('knowledge_topics');
  h.provider = async params => ({ ...(await defaultProvider(params)), output_parsed: { topics: [topic('migration_outage_topic')] } });
  assert.equal((await h.call('learn', { topicKeys: ['migration_outage_topic'] })).status, 200);
  assert.equal((await (await h.call('learn', { topicKeys: ['migration_outage_topic'] })).json()).cache.hits, 1);
  h.provider = async () => { throw new Error('Synthetic model failure'); };
  const failed = await h.call('learn', { topicKeys: ['migration_failed_topic'] });
  assert.equal(failed.status, 400);
  assert.match((await failed.json()).error, /Learning content failed/);
});
