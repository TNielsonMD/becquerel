import { randomUUID } from "node:crypto";
import { detectIntegrityIssues } from "@/lib/radiology/integrity";
import { retrieveRelevantKnowledge } from "@/lib/radiology/knowledge";
import { useMockAI } from "@/lib/ai/client";
import { runReviewModel, type ReviewTelemetry, type ReviewRunConfig } from "@/lib/ai/review";
import { buildMockReview } from "@/lib/mock/review";
import { normalizeTopicKey } from "@/lib/learn/topicKeys";
import type { ReviewOptions, ReviewResponse } from "@/lib/types";
import { traceStage, traceStageSync } from "@/lib/latency/trace";


export async function reviewReport(input: { report: string; options: ReviewOptions }, forceReal = false, onTelemetry?: (telemetry: ReviewTelemetry) => void, config?: ReviewRunConfig, signal?: AbortSignal) {
    signal?.throwIfAborted();
    const { integrityHints, knowledge } = traceStageSync("review.preprocessing", "server", () => ({
      integrityHints: detectIntegrityIssues(input.report),
      knowledge: retrieveRelevantKnowledge(input.report),
    }));

    const raw = !forceReal && useMockAI()
      ? buildMockReview(input.report)
      : await runReviewModel({
          report: input.report,
          secondLook: input.options.secondLook,
          majorEditsOnly: input.options.majorEditsOnly,
          integrityHints,
          knowledge,
        }, onTelemetry, config, signal);

    return traceStage("review.postprocessing", "server", async () => {
    const seenTopics = new Set<string>();
    const modelTopics = raw.learnTopics
      .map((topic) => ({ ...topic, topicKey: normalizeTopicKey(topic.topicKey) }))
      .filter((topic) => {
        if (!topic.topicKey || seenTopics.has(topic.topicKey)) return false;
        seenTopics.add(topic.topicKey);
        return true;
      })
      .slice(0, 4);
    // A useful review can occasionally omit optional Learn descriptors entirely.
    // In that case, reuse the stable, generic, PHI-free finding keys already emitted
    // for Second Look rather than sending report text to Learn or running another model.
    const learnTopics = modelTopics.length > 0
      ? modelTopics
      : raw.secondLook
          .map((item) => normalizeTopicKey(item.findingKey))
          .filter((topicKey) => {
            if (!topicKey || seenTopics.has(topicKey)) return false;
            seenTopics.add(topicKey);
            return true;
          })
          .slice(0, 4)
          .map((topicKey) => ({ topicKey, title: titleFromTopicKey(topicKey) }));

    const response: ReviewResponse = {
      secondLook: input.options.secondLook
        ? raw.secondLook.slice(0, 4).map((item, index) => ({
            ...item,
            id: `sl-${index + 1}`,
            feedbackId: randomUUID(),
          }))
        : [],
      edits: raw.edits.map((item, index) => ({ ...item, id: `edit-${index + 1}` })),
      impression: raw.impression,
      learnTopics,
      studyTags: knowledge.studyTags,
    };

    return response;
    });
}

function titleFromTopicKey(topicKey: string) {
  return topicKey.replaceAll("_", " ").replace(/\b\w/g, character => character.toUpperCase());
}
