import type { ImpressionOnlyResponse } from "@/lib/types";

export function buildMockImpression(report: string): ImpressionOnlyResponse {
  const existing = report.match(/(?:^|\n)\s*IMPRESSION\s*:\s*([\s\S]*)$/i)?.[1]
    ?.split(/\n+/).map(line => line.replace(/^\s*\d+[.)]\s*/, "").trim()).filter(Boolean).slice(0, 8) ?? [];
  return {
    impression: existing.length ? existing : ["No acute abnormality identified in the supplied report."],
    reconciliationAlerts: [],
  };
}
