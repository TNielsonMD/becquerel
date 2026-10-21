import { recordModelUsage, recordModelAttempt } from "@/lib/member-analytics/context";
import { zodTextFormat } from "openai/helpers/zod";
import { getOpenAIClient } from "./client";
import { IMPRESSION_ONLY_PROMPT } from "./prompts/impressionPrompt";
import { ImpressionOnlyModelSchema, type ImpressionOnlyModelOutput } from "./schemas/impression";
import { currentLatencyTrace, traceStage, traceStageSync } from "@/lib/latency/trace";

export type ImpressionTelemetry = {
  model: string;
  reasoningEffort: string;
  inputTokens: number | null;
  cachedInputTokens: number | null;
  outputTokens: number | null;
  reasoningTokens: number | null;
};

export type ImpressionRunConfig = {
  model?: string;
  reasoningEffort?: "none" | "low" | "medium" | "high";
};

export function impressionConfiguration(config?: ImpressionRunConfig) {
  const model = config?.model ?? process.env.OPENAI_IMPRESSION_MODEL ?? "gpt-6.1-sol";
  const configured = config?.reasoningEffort ?? process.env.OPENAI_IMPRESSION_REASONING ?? "medium";
  if (!["none", "low", "medium", "high"].includes(configured)) throw new Error("OPENAI_IMPRESSION_REASONING must be none, low, medium, or high.");
  return { model, reasoningEffort: configured as ImpressionRunConfig["reasoningEffort"] & string };
}

export async function runImpressionModel(report: string, onTelemetry?: (value: ImpressionTelemetry) => void, config?: ImpressionRunConfig, signal?: AbortSignal): Promise<ImpressionOnlyModelOutput> {
  signal?.throwIfAborted();
  const openai = getOpenAIClient();
  const { model, reasoningEffort } = impressionConfiguration(config);
  const callNumber = (currentLatencyTrace()?.events.filter(event => event.category === "model").length ?? 0) + 1;
  const metadata = { callNumber, model, reasoningEffort, dependsOn: "impression.request_parse", inputTokens: null as number | null, cachedInputTokens: null as number | null, outputTokens: null as number | null, reasoningTokens: null as number | null, totalTokens: null as number | null };
  recordModelAttempt();
  const response = await traceStage("impression.model_api_and_sdk_parse", "model", () => openai.responses.parse({
    model,
    reasoning: { effort: reasoningEffort },
    store: false,
    input: [
      { role: "system", content: IMPRESSION_ONLY_PROMPT },
      { role: "user", content: `REPORT:\n<<<REPORT\n${report}\nREPORT` },
    ],
    text: { format: zodTextFormat(ImpressionOnlyModelSchema, "radiology_impression_only") },
  }, ...(signal ? [{ signal }] : [])), metadata);
  recordModelUsage(response);
  metadata.inputTokens = response.usage?.input_tokens ?? null;
  metadata.cachedInputTokens = response.usage?.input_tokens_details?.cached_tokens ?? null;
  metadata.outputTokens = response.usage?.output_tokens ?? null;
  metadata.reasoningTokens = response.usage?.output_tokens_details?.reasoning_tokens ?? null;
  metadata.totalTokens = response.usage?.total_tokens ?? null;
  onTelemetry?.({ model: response.model, reasoningEffort, inputTokens: metadata.inputTokens, cachedInputTokens: metadata.cachedInputTokens, outputTokens: metadata.outputTokens, reasoningTokens: metadata.reasoningTokens });
  if (!response.output_parsed) throw new Error("Impression model did not return structured output.");
  return traceStageSync("impression.schema_validation", "parsing", () => ImpressionOnlyModelSchema.parse(response.output_parsed), metadata);
}
