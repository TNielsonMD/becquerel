import { recordModelUsage, recordModelAttempt } from "@/lib/member-analytics/context";
import { zodTextFormat } from "openai/helpers/zod";
import { getOpenAIClient } from "./client";
import { LEARN_PROMPT } from "./prompts/learnPrompt";
import { LearnModelSchema, type LearnModelOutput } from "./schemas/learn";
import type { LearnTopicDescriptor } from "@/lib/types";
import { currentLatencyTrace, traceStage, traceStageSync } from "@/lib/latency/trace";

export async function runLearnModel(topics: LearnTopicDescriptor[], signal?: AbortSignal): Promise<LearnModelOutput> {
  signal?.throwIfAborted();
  const openai = getOpenAIClient();
  const model = process.env.OPENAI_LEARN_MODEL;
  if (!model) throw new Error("OPENAI_LEARN_MODEL must be configured.");

  const genericDescriptors = topics.map((topic) => ({
    topicKey: topic.topicKey,
    title: topic.title,
  }));

  const callNumber = (currentLatencyTrace()?.events.filter(event => event.category === "model").length ?? 0) + 1;
  const modelTimingMetadata = { callNumber, model, reasoningEffort: "low", dependsOn: "learn.cache_recheck", inputTokens: null as number | null, cachedInputTokens: null as number | null, outputTokens: null as number | null, reasoningTokens: null as number | null, totalTokens: null as number | null };
  recordModelAttempt();
  const response = await traceStage("learn.model_api_and_sdk_parse", "model", () => openai.responses.parse({
    model,
    reasoning: { effort: "low" },
    store: false,
    input: [
      { role: "system", content: LEARN_PROMPT },
      { role: "user", content: `TOPICS TO BUILD:\n${JSON.stringify(genericDescriptors, null, 2)}` },
    ],
    text: {
      format: zodTextFormat(LearnModelSchema, "canonical_radiology_learning_topics"),
    },
  }, ...(signal ? [{ signal }] : [])), modelTimingMetadata);
  recordModelUsage(response);
  modelTimingMetadata.inputTokens = response.usage?.input_tokens ?? null;
  modelTimingMetadata.cachedInputTokens = response.usage?.input_tokens_details?.cached_tokens ?? null;
  modelTimingMetadata.outputTokens = response.usage?.output_tokens ?? null;
  modelTimingMetadata.reasoningTokens = response.usage?.output_tokens_details?.reasoning_tokens ?? null;
  modelTimingMetadata.totalTokens = response.usage?.total_tokens ?? null;

  if (!response.output_parsed) throw new Error("Learn model did not return structured output.");
  return traceStageSync("learn.schema_validation", "parsing", () => LearnModelSchema.parse(response.output_parsed), {
    model: response.model,
    inputTokens: response.usage?.input_tokens ?? null,
    cachedInputTokens: response.usage?.input_tokens_details?.cached_tokens ?? null,
    outputTokens: response.usage?.output_tokens ?? null,
    reasoningTokens: response.usage?.output_tokens_details?.reasoning_tokens ?? null,
    totalTokens: response.usage?.total_tokens ?? null,
  });
}
