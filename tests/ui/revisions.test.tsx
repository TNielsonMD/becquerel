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
test('collapsed Impression keeps Apply All and content while hiding only its presentation', () => {
  const html = renderToStaticMarkup(<ImpressionCard impression={['Current clinical result.']} loading={false} onApplyAll={() => {}} presentation="collapsed" onPresentationChange={() => {}}/>);
  assert.match(html, /Apply All/);
  assert.match(html, /id="impression-content" hidden=""/);
  assert.match(html, /Current clinical result/);
  assert.match(html, /aria-label="Show Impression"/);
});
test('Second Look exposes section and item collapse controls alongside unchanged feedback', () => {
  const html = renderToStaticMarkup(<SecondLookCard items={[{id:'one',feedbackId:'feedback-one',feedbackKey:'synthetic',findingKey:'synthetic',associationKey:'synthetic',title:'Synthetic finding',reason:'Check the described finding.',priority:'high',confidence:'high'}]} feedback={{}} loading={false} onFeedback={() => {}}/>);
  assert.match(html, /Collapse all/);
  assert.match(html, /Collapse Second Look item: Synthetic finding/);
  assert.match(html, /aria-expanded="true"/);
  assert.match(html, />Useful<\/span>/);
  assert.match(html, />Not useful<\/span>/);
});
