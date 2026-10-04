import assert from "node:assert/strict";
import { buildFeedbackRow } from "../lib/feedback";
import { getOpenAIClient } from "../lib/ai/client";
import { ReviewModelSchema } from "../lib/ai/schemas/review";
import { reviewReport } from "../lib/review/service";
import { createLearnResolver, LearnRequestSchema } from "../lib/learn/service";
import type { CanonicalLearnTopic } from "../lib/types";
import { normalizeTopicKey } from "../lib/learn/topicKeys";

async function main() {
  process.env.OPENAI_API_KEY = "local-test-placeholder";
  process.env.OPENAI_REVIEW_MODEL = "unchanged-review-model";
  const client = getOpenAIClient();
  let reviewCalls = 0;
  let omitLearnTopics = false;
  const parse = client.responses.parse;
  client.responses.parse = (async (request: any) => {
    reviewCalls++;
    assert.equal(request.model, "unchanged-review-model");
    assert.deepEqual(request.reasoning, { effort: "low" }, "Production reasoning must default to low.");
    assert.equal(request.store, false);
    const learnProperties = request.text.format.schema.properties.learnTopics.items.properties;
    assert.deepEqual(Object.keys(learnProperties).sort(), ["title", "topicKey"]);
    return { model: request.model, output_parsed: {
      secondLook: [{ feedbackKey: "cirrhosis__portal_vein_thrombosis", findingKey: "cirrhosis", associationKey: "portal_vein_thrombosis", title: "Check portal vein patency", reason: "Review the portal vein.", priority: "high", confidence: "needs_image_confirmation" }],
      edits: [], impression: ["Cirrhosis."], learnTopics: omitLearnTopics ? [] : [{ topicKey: "hepatic_cirrhosis", title: "Cirrhosis" }],
    } };
  }) as typeof parse;
  try {
    const result = await reviewReport({ report: "Liver: Cirrhotic morphology. Scan delay: BT sec.", options: { secondLook: true, majorEditsOnly: true } }, true);
    assert.equal(reviewCalls, 1);
    assert.deepEqual(result.learnTopics, [{ topicKey: "cirrhosis", title: "Cirrhosis" }]);
    assert.match(result.secondLook[0].feedbackId, /^[a-f0-9-]{36}$/);
    assert.equal(result.secondLook[0].feedbackKey, "cirrhosis__portal_vein_thrombosis");
    assert.ok(ReviewModelSchema.safeParse({ ...result, learnTopics: [] }).success);
    omitLearnTopics = true;
    const fallback = await reviewReport({ report: "Liver: Cirrhotic morphology. Scan delay: BT sec.", options: { secondLook: true, majorEditsOnly: true } }, true);
    assert.deepEqual(fallback.learnTopics, [{ topicKey: "cirrhosis", title: "Cirrhosis" }], "Second Look finding keys should preserve Learn when the optional descriptor array is empty.");
    assert.equal(reviewCalls, 2);
  } finally { client.responses.parse = parse; }

  assert.equal(normalizeTopicKey("cirrhotic morphology"), "cirrhosis");
  assert.equal(normalizeTopicKey("cystic renal lesion"), "renal_cystic_lesion");
  assert.equal(LearnRequestSchema.safeParse({ topicKeys: ["cirrhosis"], report: "private case" }).success, false);
  const cache = new Map<string, CanonicalLearnTopic>();
  let generations = 0;
  let saves = 0;
  const resolve = createLearnResolver({
    async lookup(keys) { return { found: new Map(keys.flatMap(k => cache.has(k) ? [[k, cache.get(k)!] as const] : [])), missing: keys.filter(k => !cache.has(k)) }; },
    async save(topics) { saves++; for (const t of topics) { assert.deepEqual(Object.keys(t).sort(), ["associations", "boardPearl", "imagingPearls", "managementImplications", "mimics", "title", "topicKey"]); cache.set(t.topicKey, t); } },
    async generate(d) { generations++; assert.deepEqual(Object.keys(d).sort(), ["title", "topicKey"]); return { ...d, associations: ["Portal vein thrombosis"], imagingPearls: ["Assess portal vein patency."], mimics: [], managementImplications: [], boardPearl: null }; },
  });
  const [a, b] = await Promise.all([resolve(["hepatic cirrhosis"]), resolve(["cirrhosis"])]);
  assert.equal(generations, 1, "Concurrent cache misses should share generation.");
  assert.equal(saves, 1);
  assert.equal(a.topics[0].references[0].source, "radiopaedia");
  assert.equal(b.topics[0].associations[0].status, "review_if_relevant");
  const hit = await resolve(["cirrhosis", "hepatic cirrhosis"]);
  assert.equal(hit.cache.hits, 1);
  assert.equal(hit.cache.misses, 0);
  assert.equal(generations, 1, "Cache hit must not generate content.");
  await resolve(["renal_cystic_lesion"]);
  assert.equal(generations, 2, "Only new topics should generate.");
  const feedbackRow = buildFeedbackRow("123e4567-e89b-42d3-a456-426614174001", {
    action: "vote", feedback: "useful", feedbackId: "123e4567-e89b-42d3-a456-426614174000",
    feedbackKey: "cirrhosis__portal_vein_thrombosis", findingKey: "cirrhosis",
    associationKey: "portal_vein_thrombosis", studyTags: [], priority: "high",
  });
  assert.equal(feedbackRow.user_id, "123e4567-e89b-42d3-a456-426614174001");
  assert.ok(!("report" in feedbackRow));
  assert.ok(!("anonymous_user_id" in feedbackRow));
  console.log("Architecture checks passed: one Review call, low default reasoning, lightweight descriptors, key-only Learn, cache reuse/concurrency, canonical-only persistence payloads, registry references, feedback IDs.");
}
main().catch(() => { console.error("Architecture checks failed."); process.exitCode = 1; });
