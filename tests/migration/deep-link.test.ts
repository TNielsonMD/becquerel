import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RouteHarness, USER_A, requireLocal } from './helpers/route-harness';
const h = new RouteHarness().install();
h.stubModule('next/navigation', { redirect: (path: string) => { throw new Error(`TEST_REDIRECT:${path}`); } });
h.stubModule('./components/BecquerelApp.tsx', { BecquerelApp: function ClientBoundary() {} });
const page = requireLocal('./app/revisions/page.tsx').default;
after(() => h.close());
for (const params of [{ tab: 'learn', topic: 'cirrhosis' }, { tab: 'learn', topic: 'missing_generic_topic' }, { tab: 'learn', topic: 'invalid123' }, { tab: 'learn' }, { tab: 'revisions' }]) test('Executed SSR never resolves or serializes Learn: ' + JSON.stringify(params), async () => {
  const before = h.calls.length;
  const element = await page({ searchParams: Promise.resolve(params) });
  assert.equal(element.props.userId, USER_A); assert.equal(element.props.initialActiveTab, params.tab === 'learn' ? 'learn' : 'revisions');
  assert.equal('initialLearn' in element.props, false); assert.equal('topic' in element.props, false);
  assert.equal(h.providerCalls.length, 0); assert.equal(h.tables.member_api_requests.length, 0);
  assert.ok(!h.calls.slice(before).some(c => /knowledge_topics|radiographics|radiopaedia/.test(c.table)));
});
test('SSR preserves mode/preference gates without educational work', async () => {
  const prefs = h.tables.user_preferences.find(r => r.user_id === USER_A)!;
  for (const patch of [{ learn_enabled: false, review_mode: 'full' }, { learn_enabled: true, review_mode: 'impression_only' }]) {
    Object.assign(prefs, patch); assert.equal((await page({ searchParams: Promise.resolve({ tab: 'learn', topic: 'missing_generic_topic' }) })).props.initialActiveTab, 'revisions');
  }
  Object.assign(prefs, { learn_enabled: true, review_mode: 'full' }); assert.equal(h.providerCalls.length, 0);
});
test('SSR preserves owner-scoped saved identifiers', async () => {
  h.tables.saved_topics.push({ user_id: USER_A, topic_key: 'cirrhosis' }, { user_id: 'other', topic_key: 'unrelated' });
  h.tables.saved_articles.push({ user_id: USER_A, source_type: 'radiographics', source_id: 'synthetic' });
  const props = (await page({ searchParams: Promise.resolve({}) })).props;
  assert.deepEqual(props.initialSavedTopics, ['cirrhosis']); assert.deepEqual(props.initialSavedArticles, ['radiographics:synthetic']);
  assert.ok(h.calls.filter(c => /saved_/.test(c.table)).every(c => c.query.includes('user_id=eq.' + USER_A)));
});
test('SSR unauthenticated redirect is preserved', async () => { h.identity = null; try { await assert.rejects(page({ searchParams: Promise.resolve({ tab: 'learn' }) }), /TEST_REDIRECT:\/login/); } finally { h.member(); } });
test('SSR unauthorized membership redirect is preserved', async () => { h.tables.allowed_users[0].is_active = false; try { await assert.rejects(page({ searchParams: Promise.resolve({ tab: 'learn' }) }), /TEST_REDIRECT:\/access-denied/); } finally { h.tables.allowed_users[0].is_active = true; } });
test('SSR source cannot import or relay Learn processing', () => { const source = readFileSync('app/revisions/page.tsx','utf8'); assert.doesNotMatch(source,/resolveLearnTopics|getSuggestedReading|canManageRadiopaedia|initialLearn=|params\.topic|fetch\(/); });
