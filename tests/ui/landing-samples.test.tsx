import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { examples } from '../../components/landing/cases';
import { caseLinks, reportText, type Reading } from '../../components/landing/case-model';
import { hasAdvisoryLanguage } from '../../lib/ui/report-application';

test('each sample review names its target and offers the case-specific findings', () => {
  const labels = examples.map(({ exam, check }) => [exam, check.action, check.outcomes.map(o => o.label)]);
  assert.deepEqual(labels, [
    ['Liver MRI', 'Review portal vein', ['Enhancement', 'No enhancement', 'Equivocal']],
    ['Pancreas CT', 'Review splenic artery', ['Pseudoaneurysm', 'Tortuous vessel']],
    ['Knee MRI', 'Review medial condyle', ['Fracture line', 'Focal edema without fracture']],
  ]);
});

test('the liver MRI reserves LR-TIV for the enhancing tissue branch', () => {
  const [liver, pancreas, knee] = examples;
  assert.match(pancreas.report, /pancrea/i);
  assert.match(knee.report, /menisc/i);
  const draft = reportText(liver, null, true);
  assert.match(draft, /portal vein/i);
  assert.match(draft, /hepatocellular carcinoma|\bHCC\b/i);
  assert.match(liver.links[0].impression, /indeterminate|uncertain|undetermined|incompletely characterized/i);
  assert.doesNotMatch(draft, /LR-TIV/i);

  assert.equal(liver.check.outcomes.length, 3);
  const [enhancing, nonenhancing, equivocal] = liver.check.outcomes;
  assert.match(enhancing.source, /enhancing soft tissue|soft tissue.*enhance/i);
  assert.match(enhancing.impression, /LR-TIV/i);
  assert.match(nonenhancing.impression, /bland/i);
  assert.match(equivocal.impression, /indeterminate|uncertain|undetermined/i);
  for (const outcome of [nonenhancing, equivocal]) {
    assert.doesNotMatch(reportText(liver, outcome, true), /LR-TIV/i);
  }
});

for (const item of examples) {
  test(item.exam + ' gives Becqi three distinct prompts, two answers and suggested reading', () => {
    const prompts = item.prompts.map(prompt => prompt.trim().toLowerCase());
    assert.equal(prompts.length, 3);
    assert.equal(new Set(prompts.filter(Boolean)).size, 3);
    assert.equal(item.answers.length, 2);
    assert.ok(item.answers.every(answer => answer.trim()));
    assert.ok(item.articles.length > 0);
  });

  test(item.exam + ' links every impression to the selected findings', () => {
    assert.doesNotMatch(item.report, /^\s*impression\s*:/im);
    const { outcomes } = item.check;
    assert.ok(outcomes.length >= 2);
    assert.equal(new Set(outcomes.map(o => o.label)).size, outcomes.length);
    for (const outcome of [null, ...outcomes]) {
      const findings = reportText(item, outcome, false);
      const [updated, unchanged] = caseLinks(item, outcome);
      assert.deepEqual(unchanged, item.links[1]);
      const expected = outcome ?? item.links[0];
      assert.equal(updated.source, expected.source);
      assert.equal(updated.impression, expected.impression);
      assert.equal(updated.phrase, expected.phrase);
      if (outcome) assert.ok(outcome.answer.trim());
      for (const { source, impression, phrase } of [updated, unchanged]) {
        assert.ok(source.trim() && findings.split(source).length === 2, source);
        assert.ok(phrase.trim() && impression.includes(phrase), phrase);
      }
    }
  });

  test(item.exam + ' can switch branches, apply the current impression and restore the original', () => {
    const parts = item.report.split(item.links[0].source);
    assert.equal(parts.length, 2, 'The edit must target exactly one passage');
    for (const outcome of [null, ...item.check.outcomes, null]) {
      const replacement = outcome ?? item.links[0];
      const findings = parts.join(replacement.source);
      const [first, second] = outcome?.first ? [replacement, item.links[1]] : [item.links[1], replacement];
      const applied = reportText(item, outcome, true);
      assert.equal(applied, findings + '\n\nIMPRESSION:\n1. ' + first.impression + '\n2. ' + second.impression);
      assert.equal(hasAdvisoryLanguage(applied), false, 'Review guidance leaked into the report');
      assert.equal(reportText(item, outcome, false), findings);
    }
    assert.equal(reportText(item, null, false), item.report);
  });
}

test('each suggested reading matches its DOI in the bundled RadioGraphics catalog', () => {
  const file = 'data/radiographics/radiographics_rgteam_top10_manifest.json';
  type Entry = Pick<Reading, 'title' | 'doi'> & { publication_date: string };
  const { articles }: { articles: Entry[] } = JSON.parse(readFileSync(file, 'utf8'));
  const catalog = new Map(articles.map(article => [article.doi.toLowerCase(), article]));
  for (const item of examples) {
    for (const { doi, title, year } of item.articles) {
      const entry = catalog.get(doi.toLowerCase());
      assert.ok(entry, doi);
      assert.equal(entry.title.toLowerCase(), title.toLowerCase(), doi);
      assert.equal(Number(entry.publication_date.slice(0, 4)), year, doi);
    }
  }
});
