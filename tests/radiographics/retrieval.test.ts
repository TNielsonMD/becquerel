import test from "node:test";
import assert from "node:assert/strict";
import { transparentHybridScore } from "../../lib/radiographics/ranking";

test("primary exact overlap outranks generic semantic similarity", () => {
  const hcc = transparentHybridScore({ overlaps: ["primary", "major"], semanticSimilarity: .7 });
  const generic = transparentHybridScore({ overlaps: [], semanticSimilarity: .99 });
  assert.ok(hcc.total > generic.total);
});
test("major overlap outranks supporting overlap", () => assert.ok(transparentHybridScore({ overlaps: ["major"], semanticSimilarity: 0 }).total > transparentHybridScore({ overlaps: ["supporting"], semanticSimilarity: 0 }).total));
