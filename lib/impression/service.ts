import { runImpressionModel, type ImpressionRunConfig, type ImpressionTelemetry } from "@/lib/ai/impression";
import { useMockAI } from "@/lib/ai/client";
import { buildMockImpression } from "@/lib/mock/impression";
import type { ImpressionOnlyResponse } from "@/lib/types";
import { traceStage } from "@/lib/latency/trace";

export async function generateImpressionOnly(report: string, forceReal = false, onTelemetry?: (value: ImpressionTelemetry) => void, config?: ImpressionRunConfig, signal?: AbortSignal): Promise<ImpressionOnlyResponse> {
  signal?.throwIfAborted();
  const result = !forceReal && useMockAI() ? buildMockImpression(report) : await runImpressionModel(report, onTelemetry, config, signal);
  return traceStage("impression.postprocessing", "server", async () => ({
    impression: result.impression.slice(0, 8),
    reconciliationAlerts: result.reconciliationAlerts.slice(0, 2),
  }));
}
