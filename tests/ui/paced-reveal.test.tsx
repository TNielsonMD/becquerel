import test from 'node:test';
import assert from 'node:assert/strict';
import { createPacedReveal } from '../../lib/ui/paced-reveal';
import { minimizedImpressionHeight } from '../../lib/ui/right-column';
import { readFileSync } from 'node:fs';

function clock() {
  const callbacks = new Map<number, () => void>(); let id = 0;
  return { scheduler: { schedule: (cb: () => void) => { callbacks.set(++id, cb); return id; }, cancel: (key: unknown) => { callbacks.delete(key as number); } },
    tick() { const entry = callbacks.entries().next().value; if (entry) { callbacks.delete(entry[0]); entry[1](); } },
    get pending() { return callbacks.size; } };
}
test('a fast incoming answer is buffered; progressive output preserves order and drains exactly', async () => {
  const timer = clock(), output: string[] = [];
  const reveal = createPacedReveal(text => output.push(text), timer.scheduler);
  const chunks = ['# Key considerations\n\n', 'Phrase with **bold** and a [source](https://example.com). '.repeat(80), 'Final paragraph.'];
  chunks.forEach(text => reveal.append(text));
  assert.equal(output.length, 0);
  let finished = false; const completion = reveal.finish().then(() => { finished = true; });
  timer.tick(); assert.ok(output[0].length < chunks.join('').length);
  assert.equal(finished, false);
  let ticks = 1;
  while (timer.pending) { timer.tick(); ticks++; assert.ok(ticks < 60, 'long bursts catch up in under 1.8s at 30ms/tick'); }
  await completion;
  assert.equal(output.at(-1), chunks.join(''));
  output.forEach((text, index) => { assert.ok(chunks.join('').startsWith(text)); if (index) assert.ok(text.length > output[index - 1].length); });
});
test('short answers reveal in one tick and later deltas restart scheduling', async () => {
  const timer = clock(); let visible = '';
  const reveal = createPacedReveal(text => { visible = text; }, timer.scheduler);
  reveal.append('Yes — this favors IPMN.'); timer.tick();
  assert.equal(visible, 'Yes — this favors IPMN.'); assert.equal(timer.pending, 0);
  reveal.append('\nAdditional context.'); timer.tick(); await reveal.finish();
  assert.equal(visible, 'Yes — this favors IPMN.\nAdditional context.');
});
test('Stop flushes all already received/completed text and resolves the pending drain', async () => {
  const timer = clock(); let visible = '';
  const reveal = createPacedReveal(text => { visible = text; }, timer.scheduler);
  const answer = 'Long completed answer. '.repeat(100);
  reveal.append(answer); const completion = reveal.finish(); timer.tick(); reveal.flush(); await completion;
  assert.equal(visible, answer); assert.equal(timer.pending, 0);
});
test('cleanup cancels timers/drains and prevents stale callbacks or appends', async () => {
  const timer = clock(); let writes = 0;
  const reveal = createPacedReveal(() => { writes++; }, timer.scheduler);
  reveal.append('Pending answer'); const completion = reveal.finish(); reveal.dispose(); await completion;
  reveal.append('stale'); reveal.flush(); timer.tick();
  assert.equal(writes, 0); assert.equal(timer.pending, 0);
});
test('reduced-motion reveal has no artificial delay or timer', async () => {
  const timer = clock(); let visible = '';
  const reveal = createPacedReveal(text => { visible = text; }, timer.scheduler, true);
  reveal.append('Immediate reduced-motion answer.'); await reveal.finish();
  assert.equal(visible, 'Immediate reduced-motion answer.'); assert.equal(timer.pending, 0);
});
test('minimized Impression uses 53% even when full-height report leaves extra room', () => {
  for (const height of [520, 908, 1200]) {
    assert.equal(minimizedImpressionHeight(height, 'compact'), height * .53);
    assert.ok(minimizedImpressionHeight(height, 'expanded') > height * .53);
    assert.ok(minimizedImpressionHeight(height, 'expanded') <= height - 96);
    assert.equal(minimizedImpressionHeight(height, 'collapsed'), 56);
  }
});
test('Thinking shimmer provides a static reduced-motion fallback', () => {
  const css = readFileSync('app/globals.css', 'utf8');
  assert.match(css, /\.becqi-thinking[^}]*becqi-thinking-shimmer/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.becqi-thinking \{ animation: none/);
});

test('concise resource prose reveals progressively through the ordinary queue and drains verbatim',async()=>{
 const timer=clock(),output:string[]=[];
 const text='I’d start with these two resources in Becquerel for testicular torsion.\n\nOpen them below, or use Save to Library to keep a supported item for later.';
 const reveal=createPacedReveal(value=>output.push(value),timer.scheduler);
 for(const chunk of text.match(/.{1,32}(?:\s|$)|\S+/gs)??[])reveal.append(chunk);
 const done=reveal.finish();timer.tick();assert.ok(output[0].length>0&&output[0].length<text.length);
 while(timer.pending)timer.tick();await done;assert.ok(output.length>2);assert.equal(output.at(-1),text);
});
