import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RouteHarness, USER_A, requireLocal } from './helpers/route-harness';
const h = new RouteHarness().install();
h.stubModule('next/navigation', { redirect: (path: string) => { throw new Error('REDIRECT:' + path); } });
h.stubModule('./components/ProfileWorkspace.tsx', { ProfileWorkspace: function ProfileClientBoundary() {} });
const layout = requireLocal('./app/profile/layout.tsx').default;
after(() => h.close());
test('Executed Profile SSR returns only verified identity/preferences, no saved rows or saved reads', async () => {
  h.tables.saved_topics.push({ user_id: USER_A, title: 'SYNTHETIC_PROSE_SENTINEL', description: 'SYNTHETIC_DESCRIPTION' });
  h.identity!.app_metadata = { provider: 'google' };
  const element = await layout({ children: 'Synthetic settings child' });
  const props = element.props.children[0].props;
  assert.equal(props.userId, USER_A); assert.ok(props.initialPreferences); assert.ok(props.email);
  assert.equal('topics' in props, false); assert.equal('articles' in props, false); assert.equal('loadError' in props, false);
  assert.doesNotMatch(JSON.stringify(element), /SYNTHETIC_PROSE_SENTINEL|SYNTHETIC_DESCRIPTION/);
  assert.ok(!h.calls.some(call => /saved_topics|saved_articles|radiographics/.test(call.table)));
});
test('Profile cookie redirects retain existing distinctions', async () => {
  h.identity = null; await assert.rejects(layout({ children: null }), /REDIRECT:\/login/); h.member();
  h.tables.allowed_users[0].is_active = false; await assert.rejects(layout({ children: null }), /REDIRECT:\/access-denied/); h.tables.allowed_users[0].is_active = true;
});
test('Every browser save caller uses typed transport/state, without URL-based save helper or relays', () => {
  for (const path of ['components/BecquerelApp.tsx', 'components/BecqiPanel.tsx', 'components/ProfileLibrary.tsx']) {
    const source = readFileSync(path, 'utf8'); assert.doesNotMatch(source, /fetch\(["']\/api\/saved-|fetch\(endpoint|endpoint:\s*["']\/api\/saved-/); assert.match(source, /savedResources|resources\.mutate/);
  }
  const helper = readFileSync('lib/ui/resource-save.ts', 'utf8'); assert.doesNotMatch(helper, /endpoint|\/api\//); assert.match(helper, /collection: 'topics'/); assert.match(helper, /collection: 'articles'/);
  for (const path of ['app/revisions/page.tsx', 'app/profile/layout.tsx']) assert.doesNotMatch(readFileSync(path, 'utf8'), /saved_topics|saved_articles|createAdminClient|initialSaved/);
});
test('Library Settings stays independent; search, counts, source badges and deep links survive', () => {
  const workspace = readFileSync('components/ProfileWorkspace.tsx', 'utf8');
  assert.match(workspace, /enabled=\{!settingsActive\}/); assert.match(workspace, /<ProfileSettings/); assert.doesNotMatch(workspace, /resources\.status|fetch\(/);
  const library = readFileSync('components/ProfileLibrary.tsx', 'utf8');
  for (const text of ['Search Library', 'Saved Topics', 'Saved Articles', 'external_doi', 'external_journal', 'radiographics_articles', 'Show full summary', 'encodeURIComponent(topic.topic_key)']) assert.ok(library.includes(text));
  assert.match(library, /resources.status === 'ready'/); assert.match(library, /resources.status === 'loading'/); assert.doesNotMatch(library, /window.location.reload|initialTopics|initialArticles/);
});
