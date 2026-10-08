import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { BecqiMarkdown } from '../../components/BecqiMarkdown';
import { ReportEditor } from '../../components/ReportEditor';
import { ImpressionCard } from '../../components/ImpressionCard';
import { SecondLookCard } from '../../components/SecondLookCard';
import { boundedImpressionHeight, impressionHeight } from '../../lib/ui/right-column';
import { copyCurrentReport } from '../../lib/ui/copy-report';

test('clipboard receives the exact current report, including applied changes and line breaks', async () => {
  const current = 'FINDINGS:\nApplied wording.\n\nIMPRESSION:\n1. Updated impression.\n';
  let copied: string | undefined;
  assert.equal(await copyCurrentReport(current, { writeText: async text => { copied = text; } }), 'copied');
  assert.equal(copied, current);
});
test('blank reports never write or claim success, and denied/missing clipboards fail safely', async () => {
  let writes = 0;
  assert.equal(await copyCurrentReport(' \n', { writeText: async () => { writes++; } }), 'empty');
  assert.equal(writes, 0);
  assert.equal(await copyCurrentReport('Synthetic report', { writeText: async () => { throw new Error('Permission denied'); } }), 'failed');
  assert.equal(await copyCurrentReport('Synthetic report'), 'failed');
});

test('resizing keeps both panels usable at small and large desktop heights', () => {
  for (const available of [520, 700, 1000]) {
    for (const requested of [-500, 0, 200, 9000]) {
      const height = boundedImpressionHeight(requested, available);
      assert.ok(height >= 112);
      assert.ok(available - height - 12 >= 300);
    }
    assert.ok(impressionHeight(available, 'compact', null) <= 260);
    assert.ok(impressionHeight(available, 'expanded', null) >= impressionHeight(available, 'compact', null));
    assert.equal(impressionHeight(available, 'collapsed', .8), 56);
  }
});
test('chat headings and lists render semantically without enabling raw HTML or unsafe links', () => {
  const html = renderToStaticMarkup(<BecqiMarkdown content={'# Main\n\n## Detail\n\n1. First\n2. Second\n\n<script>alert(1)</script> [Unsafe](javascript:alert) [Source](https://pubmed.ncbi.nlm.nih.gov/123/)'} />);
  assert.match(html, /<h2>Main<\/h2>/);
  assert.match(html, /<h3>Detail<\/h3>/);
  assert.match(html, /<ol><li>First<\/li><li>Second<\/li><\/ol>/);
  assert.doesNotMatch(html, /<script>|href="javascript:/);
  assert.match(html, /href="https:\/\/pubmed.ncbi.nlm.nih.gov\/123\/"/);
});
test('the report Copy action is available for current text and disabled for an empty report', () => {
  const props = { onChange: () => {}, onReview: () => {}, onRemove: () => {}, reviewing: false, reviewed: false, reviewMode: 'full' as const, onReviewModeChange: () => {} };
  const current = 'FINDINGS:\nApplied edit.\n\nIMPRESSION:\nCurrent impression.';
  const html = renderToStaticMarkup(<ReportEditor {...props} value={current}/>);
  assert.match(html, /aria-label="Copy current report"/);
  assert.ok(html.includes(current));
  const empty = renderToStaticMarkup(<ReportEditor {...props} value=""/>);
  assert.match(empty, /disabled="" aria-label="Copy current report"/);
});
test('collapsed Impression requires inspection before application', () => {
  const html = renderToStaticMarkup(<ImpressionCard impression={['Current clinical result.']} loading={false} onApplyAll={() => {}} presentation="collapsed" onPresentationChange={() => {}}/>);
  assert.match(html, /Inspect impression/);
  assert.doesNotMatch(html, /Apply impression/);
  assert.match(html, /id="impression-content" hidden=""/);
  assert.match(html, /Current clinical result/);
  assert.match(html, /aria-label="Show Impression"/);
});
test('Second Look exposes section and item collapse controls alongside unchanged feedback', () => {
  const html = renderToStaticMarkup(<SecondLookCard items={[{id:'one',feedbackId:'feedback-one',feedbackKey:'synthetic',findingKey:'synthetic',associationKey:'synthetic',title:'Synthetic finding',reason:'Check the described finding.',priority:'high',confidence:'high'}]} feedback={{}} loading={false} onFeedback={() => {}}/>);
  assert.match(html, /Collapse all/);
  assert.match(html, /Collapse Second Look item: Synthetic finding/);
  assert.match(html, /aria-expanded="true"/);
  assert.match(html, /aria-label="Useful"/);
  assert.match(html, /aria-label="Not useful"/);
});
test('Becqi quotes and comparison tables render without raw delimiters or unsafe HTML',()=>{
 const html = renderToStaticMarkup(<BecqiMarkdown content={'> **Confirmed wording**\n\n| Finding | Meaning |\n|---|---|\n| A | <script>test</script> |\n| B | [Unsafe](javascript:alert) |'}/>);
 assert.match(html, /<blockquote><p><strong>Confirmed wording/);
 assert.match(html, /<table><thead><tr><th scope="col">Finding/);
 assert.match(html, /data-label="Meaning"/);
 assert.doesNotMatch(html, /\|---|<script>|href="javascript:/);
});


import { Header } from '../../components/Header';
import { DEFAULT_TYPOGRAPHY } from '../../lib/types';
test('Learn navigation is hidden in Impression Only without losing the Full Review preference', () => {
  const props = { displayName: 'Synthetic user', activeTab: 'revisions' as const, onTabChange: () => {}, learnEnabled: true, theme: 'light' as const, onThemeChange: () => {}, options: { secondLook: true, majorEditsOnly: true }, onOptionsChange: () => {}, onReviewModeChange: () => {}, onFeatureIntent: () => {}, onLearnEnabledChange: () => {}, typography: DEFAULT_TYPOGRAPHY, onTypographyChange: () => {} };
  const navigation = (mode: 'full' | 'impression_only', enabled = true) => renderToStaticMarkup(<Header {...props} reviewMode={mode} learnEnabled={enabled}/>).match(/<nav[\s\S]*?<\/nav>/)?.[0] ?? '';
  assert.match(navigation('full'), />Learn<\/button>/);
  assert.doesNotMatch(navigation('impression_only'), />Learn<\/button>/);
  assert.doesNotMatch(navigation('full', false), />Learn<\/button>/);
});
