import { recordModelUsage, recordModelAttempt } from "@/lib/member-analytics/context";
import { zodTextFormat } from "openai/helpers/zod";
import { getOpenAIClient } from "./client";
import { REVIEW_PROMPT } from "./prompts/reviewPrompt";
import { ReviewModelSchema, type ReviewModelOutput } from "./schemas/review";
import type { IntegrityHint } from "@/lib/radiology/integrity";
import { currentLatencyTrace, traceStage, traceStageSync } from "@/lib/latency/trace";

export type ReviewTelemetry = {
  model: string;
  inputTokens: number | null;
  cachedInputTokens: number | null;
  outputTokens: number | null;
  reasoningTokens: number | null;
};

export type ReviewRunConfig = {
  model?: string;
  reasoningEffort?: "medium" | "low" | "none";
  onModelOutput?: (output: ReviewModelOutput) => void;
};

export async function runReviewModel(input: {
  report: string;
  secondLook: boolean;
  majorEditsOnly: boolean;
  integrityHints: IntegrityHint[];
  knowledge: ReturnType<typeof import("@/lib/radiology/knowledge").retrieveRelevantKnowledge>;
}, onTelemetry?: (telemetry: ReviewTelemetry) => void, config?: ReviewRunConfig, signal?: AbortSignal): Promise<ReviewModelOutput> {
  signal?.throwIfAborted();
  const openai = getOpenAIClient();
  const model = config?.model ?? process.env.OPENAI_REVIEW_MODEL;
  if (!model) throw new Error("OPENAI_REVIEW_MODEL is not configured.");
  const reasoningEffort = config?.reasoningEffort ?? "low";

  const learningCandidates = input.knowledge.associations.map((item) => ({
    topicKey: item.key,
    title: item.title,
  }));

  const payload = [
    `SECOND LOOK ENABLED: ${input.secondLook}`,
    `MAJOR EDITS ONLY: ${input.majorEditsOnly}`,
    "",
    "REPORT:",
    "<<<REPORT",
    input.report,
    "REPORT",
    "",
    `REPORT INTEGRITY HINTS:\n${JSON.stringify(input.integrityHints, null, 2)}`,
    `STUDY-SPECIFIC CHECKLIST:\n${JSON.stringify(input.knowledge.checklist, null, 2)}`,
    `RELEVANT ASSOCIATIONS:\n${JSON.stringify(input.knowledge.associations, null, 2)}`,
    `LEARNING TOPIC CANDIDATES:\n${JSON.stringify(learningCandidates, null, 2)}`,
  ].join("\n");

  const callNumber = (currentLatencyTrace()?.events.filter(event => event.category === "model").length ?? 0) + 1;
  const modelTimingMetadata = { callNumber, model, reasoningEffort, dependsOn: "review.preprocessing", inputTokens: null as number | null, cachedInputTokens: null as number | null, outputTokens: null as number | null, reasoningTokens: null as number | null, totalTokens: null as number | null };
  recordModelAttempt();
  const response = await traceStage("review.sol_api_and_sdk_parse", "model", () => openai.responses.parse({
    model,
    reasoning: { effort: reasoningEffort },
    store: false,
    input: [
      { role: "system", content: REVIEW_PROMPT },
      { role: "user", content: payload },
    ],
    text: {
      format: zodTextFormat(ReviewModelSchema, "radiology_review"),
    },
  }, ...(signal ? [{ signal }] : [])), modelTimingMetadata);
  recordModelUsage(response);
  modelTimingMetadata.inputTokens = response.usage?.input_tokens ?? null;
  modelTimingMetadata.cachedInputTokens = response.usage?.input_tokens_details?.cached_tokens ?? null;
  modelTimingMetadata.outputTokens = response.usage?.output_tokens ?? null;
  modelTimingMetadata.reasoningTokens = response.usage?.output_tokens_details?.reasoning_tokens ?? null;
  modelTimingMetadata.totalTokens = response.usage?.total_tokens ?? null;

  onTelemetry?.({
    model: response.model,
    inputTokens: response.usage?.input_tokens ?? null,
    cachedInputTokens: response.usage?.input_tokens_details?.cached_tokens ?? null,
    outputTokens: response.usage?.output_tokens ?? null,
    reasoningTokens: response.usage?.output_tokens_details?.reasoning_tokens ?? null,
  });
  if (!response.output_parsed) throw new Error("Review model did not return structured output.");
  const output = traceStageSync("review.schema_validation", "parsing", () => ReviewModelSchema.parse(response.output_parsed), {
    model: response.model,
    inputTokens: response.usage?.input_tokens ?? null,
    cachedInputTokens: response.usage?.input_tokens_details?.cached_tokens ?? null,
    outputTokens: response.usage?.output_tokens ?? null,
    reasoningTokens: response.usage?.output_tokens_details?.reasoning_tokens ?? null,
    totalTokens: response.usage?.total_tokens ?? null,
  });
  config?.onModelOutput?.(output);
  return output;
}
