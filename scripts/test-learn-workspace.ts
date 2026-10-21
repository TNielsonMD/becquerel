import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

async function main() {
const [pane, learnRoute, searchRoute, readingService, styles, app, learnModel, skeleton] = await Promise.all([
  readFile("components/LearnPane.tsx", "utf8"), readFile("app/api/learn/route.ts", "utf8"),
  readFile("app/api/radiographics/search/route.ts", "utf8"), readFile("lib/learn/suggestedReading.ts", "utf8"),
  readFile("app/globals.css", "utf8"), readFile("components/BecquerelApp.tsx", "utf8"),
  readFile("lib/ai/learn.ts", "utf8"),
  readFile("components/LoadingSkeleton.tsx", "utf8"),
]);

for (const section of ["Case-linked Topics", "Suggested Reading", "Common Associations", "Board Pearl"]) assert.match(pane, new RegExp(section));
assert.match(learnRoute, /getSuggestedReading\(response\.topics, 3,/);
assert.match(readingService, /searchRadiographicsArticles/);
assert.match(readingService, /radiographics_articles/);
assert.match(readingService, /resolveRadiopaediaMappings/);
assert.match(readingService, /return \[\.\.\.radiopaedia,/);
assert.doesNotMatch(pane, /Quick Reference/);
assert.match(searchRoute, /requireAuthorizedUser/);
assert.match(searchRoute, /searchRadiographicsReading/);
assert.match(styles, /grid-template-columns: minmax\(0, 1\.22fr\) minmax\(0, 1fr\)/);
assert.match(styles, /\.suggested-reading-card \{ grid-row: 4; \}/);
// The effective tab gates Learn by both mode and preference; it hides rather than
// conditionally unmounts Revisions so report/chat state survives tab switches.
assert.match(app, /const workspaceTab = reviewMode === "full" && learnEnabled \? activeTab : "revisions";/);
assert.match(app, /hidden=\{!\(workspaceTab === "revisions"\)\}[\s\S]*?<ReportEditor/);
assert.match(app, /workspaceTab === "learn" &&[\s\S]*?<LearnPane/);
assert.match(app, /onReviewReport=\{\(\) => changeTab\("revisions"\)\}/);
assert.match(learnModel, /reasoning: \{ effort: "low" \}/);
assert.match(pane, /LearnLoadingSkeleton/);
assert.match(skeleton, /role="status"/);
assert.match(skeleton, /aria-hidden="true"/);
assert.match(styles, /@keyframes skeleton-shimmer/);
assert.match(styles, /prefers-reduced-motion: reduce/);
assert.match(styles, /\[data-animations="false"\] \.skeleton-block/);

const associationStart = pane.indexOf("function CommonAssociations");
const associationEnd = pane.indexOf("function BoardPearl");
const associationComponent = pane.slice(associationStart, associationEnd);
assert.doesNotMatch(associationComponent, /SaveButton|ExternalLink|href=/);
assert.match(associationComponent, /aria-expanded/);
assert.match(associationComponent, /statusLabel/);

console.log("Learn workspace checks passed: low-reasoning generation, accessible reduced-motion skeletons, server-side RadioGraphics retrieval, four-section hierarchy, responsive order, authenticated search, and association-only controls.");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
