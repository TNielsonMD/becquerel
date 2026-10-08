import { normalizeTechnicalNames } from "@/lib/ui/editorial";
import { z } from "zod";
import { CanonicalTopicSchema } from "@/lib/ai/schemas/learn";
import { useMockAI } from "@/lib/ai/client";
import { runLearnModel } from "@/lib/ai/learn";
import { buildMockCanonicalTopics } from "@/lib/mock/learn";
import { getCanonicalTopics, saveCanonicalTopics } from "./topicRepository";
import { normalizeTopicKey } from "./topicKeys";
import { mergeTopic } from "./merge";
import type { CanonicalLearnTopic, LearnResponse, LearnTopicDescriptor } from "@/lib/types";
import { traceStage, traceStageSync } from "@/lib/latency/trace";

export const LearnRequestSchema = z.object({
  topicKeys: z.array(z.string().min(1).max(120)).min(1).max(4),
}).strict();

function descriptorFor(input: string): LearnTopicDescriptor {
  const topicKey = normalizeTopicKey(input);
  if (!/^[a-z]+(?:_[a-z]+)*$/.test(topicKey)) throw new Error("Invalid canonical topic key.");
  // Titles come from canonical keys, never client-supplied case prose.
  return { topicKey, title: normalizeTechnicalNames(topicKey.replaceAll("_", " ").replace(/\b\w/g, c => c.toUpperCase())) };
}

type Dependencies = {
  lookup: typeof getCanonicalTopics;
  save: typeof saveCanonicalTopics;
  generate: (descriptor: LearnTopicDescriptor) => Promise<CanonicalLearnTopic>;
};

/** Cache-first resolver; concurrent requests for the same missing topic share one generation. */
export function createLearnResolver(deps: Dependencies) {
  const pending = new Map<string, Promise<CanonicalLearnTopic>>();
  return async function resolveLearn(topicKeys: string[]): Promise<LearnResponse> {
    const descriptors = traceStageSync("learn.descriptor_processing", "server", () => [...new Map(topicKeys.map(key => { const d = descriptorFor(key); return [d.topicKey, d] as const; })).values()]);
    const lookup = await traceStage("learn.initial_cache_lookup", "database", () => deps.lookup(descriptors.map(d => d.topicKey)), { itemCount: descriptors.length });
    let misses = 0;
    const topics = [];
    for (const [index, descriptor] of descriptors.entries()) {
      let canonical = lookup.found.get(descriptor.topicKey);
      if (!canonical) {
        misses++;
        let generation = pending.get(descriptor.topicKey);
        if (!generation) {
          generation = (async () => {
            // Recheck because another request may have filled the cache since lookup.
            const current = await traceStage("learn.cache_recheck", "database", () => deps.lookup([descriptor.topicKey]), { itemCount: 1 });
            const cached = current.found.get(descriptor.topicKey);
            if (cached) return cached;
            const generatedRaw = await deps.generate(descriptor);
            const generated = traceStageSync("learn.generated_topic_validation", "parsing", () => CanonicalTopicSchema.strict().parse(generatedRaw));
            if (normalizeTopicKey(generated.topicKey) !== descriptor.topicKey) throw new Error("Learn model changed the requested topic key.");
            const clean = { ...generated, topicKey: descriptor.topicKey };
            await traceStage("learn.canonical_topic_save", "database", () => deps.save([clean]), { itemCount: 1 });
            return clean;
          })();
          pending.set(descriptor.topicKey, generation);
        }
        try { canonical = await generation; }
        finally { if (pending.get(descriptor.topicKey) === generation) pending.delete(descriptor.topicKey); }
      }
      topics.push(traceStageSync("learn.topic_merge", "server", () => mergeTopic(descriptor, CanonicalTopicSchema.strict().parse(canonical), index)));
    }
    return { topics, cache: { hits: descriptors.length - misses, misses } };
  };
}

export const resolveLearnTopics = createLearnResolver({
  lookup: getCanonicalTopics,
  save: saveCanonicalTopics,
  async generate(descriptor) {
    if (useMockAI()) return buildMockCanonicalTopics([descriptor])[0];
    const output = await runLearnModel([descriptor]);
    if (output.topics.length !== 1) throw new Error("Expected one canonical topic.");
    return output.topics[0];
  },
});
