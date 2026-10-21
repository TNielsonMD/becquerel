import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { RouteHarness, USER_A, requireLocal } from './helpers/route-harness';

const h = new RouteHarness().install();
h.stubModule('next/navigation', { redirect: (path: string) => { throw new Error(`TEST_REDIRECT:${path}`); } });
// Boundary-only client component marker; no rendering, browser or React lifecycle simulation.
h.stubModule('./components/BecquerelApp.tsx', { BecquerelApp: function ClientBoundary() {} });
const page = requireLocal('./app/revisions/page.tsx').default;
after(() => h.close());

test('real current RevisionsPage loads seeded Learn deep link into initial client props', async () => {
  const element = await page({ searchParams: Promise.resolve({ tab: 'learn', topic: 'cirrhosis' }) });
  assert.equal(element.props.userId, USER_A);
  assert.equal(element.props.initialActiveTab, 'learn');
  assert.equal(element.props.initialLearn.topics[0].topicKey, 'cirrhosis');
  assert.ok(Array.isArray(element.props.initialLearn.suggestedReading));
  assert.equal(h.providerCalls.length, 0);
});

test('current SSR deep-link cache miss can invoke a model without an API route or usage request wrapper', async () => {
  const key = 'migration_deeplink_topic';
  h.provider = async params => ({ id: 'synthetic-deep-link', model: params.model, output_parsed: { topics: [{ topicKey: key, title: 'Generic topic', associations: [], imagingPearls: ['Generic pearl'], mimics: [], managementImplications: [], boardPearl: null }] } });
  const count = h.tables.member_api_requests.length;
  const element = await page({ searchParams: Promise.resolve({ tab: 'learn', topic: key }) });
  assert.equal(element.props.initialLearn.topics[0].topicKey, key);
  assert.equal(h.providerCalls.length, 1);
  assert.equal(h.tables.member_api_requests.length, count);
});

test('deep-link respects learn preference and impression-only mode without generation', async () => {
  const pref = h.tables.user_preferences.find(row => row.user_id === USER_A)!;
  const before = h.providerCalls.length;
  for (const patch of [{ learn_enabled: false, review_mode: 'full' }, { learn_enabled: true, review_mode: 'impression_only' }]) {
    Object.assign(pref, patch);
    const element = await page({ searchParams: Promise.resolve({ tab: 'learn', topic: 'migration_should_not_generate' }) });
    assert.equal(element.props.initialActiveTab, 'revisions'); assert.equal(element.props.initialLearn, null);
  }
  assert.equal(h.providerCalls.length, before);
});
