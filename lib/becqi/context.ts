import { z } from "zod";
import { ActiveCaseContextSchema } from "@/lib/case-context/schema";
import type { ActiveCaseContext } from "@/lib/case-context/types";
import { RequestPreparationError } from "@/lib/privacy/prepare";
import { BECQI_PROMPT } from "./prompt";
export const HistorySchema = z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(24_000), caseContextId: z.string().uuid().optional(), caseContextVersion: z.number().int().positive().optional() }).strict();
export const BecqiRequestSchema = z.object({ message: z.string().trim().min(1).max(12_000), reviewMode: z.enum(["full", "impression_only"]).default("full"), history: z.array(HistorySchema).max(20).default([]), shownResourceIds: z.array(z.string().min(1).max(200)).max(100).optional(), caseContext: ActiveCaseContextSchema.nullable().optional(), sessionId: z.string().uuid(), turnNumber: z.number().int().min(1).max(100_000) }).strict();
export type BecqiRequest = z.infer<typeof BecqiRequestSchema>;
export const MAX_INPUT_CHARACTERS = 160_000;
export const MAX_HISTORY_CHARACTERS = 32_000;
export function serializeCaseContextForBecqi(context?: ActiveCaseContext | null) {
  if (!context) return "CURRENT CASE DATA: No active case.";
  const blocks = [`CURRENT CASE DATA (case ${context.id}, version ${context.version})`];
  if (context.study) blocks.push(`Study: ${[context.study.modality, context.study.studyType, ...(context.study.bodyRegions ?? []), ...context.study.contextTags].filter(Boolean).join(", ")}`);
  const report = context.report;
  if (report?.currentFindings) blocks.push(`Current findings/report:\n${report.currentFindings}`);
  if (report?.currentImpression) blocks.push(`Current impression:\n${report.currentImpression}`);
  if (report?.original && report.original !== report.currentFindings && report.original !== `${report.currentFindings}\n\nIMPRESSION:\n${report.currentImpression}`) blocks.push(`Original report:\n${report.original}`);
  if (context.review?.secondLook?.length) blocks.push(`SECOND LOOK\n${context.review.secondLook.map((s, i) => `${i + 1}. ${s.title}: ${s.reason} (${s.confidence})`).join("\n")}`);
  if (context.review?.edits?.length) blocks.push(`EDITS (suggestions; current findings above reflect applied changes)\n${context.review.edits.map((e, i) => `${i + 1}. ${e.originalText} → ${e.replacementText}. ${e.why}`).join("\n")}`);
  if (context.review?.reconciliationAlerts?.length) blocks.push(`RECONCILIATION ALERTS\n${context.review.reconciliationAlerts.map(a => a.message).join("\n")}`);
  return blocks.join("\n\n");
}
export function buildConversationInput(input: BecqiRequest) {
  const caseData = serializeCaseContextForBecqi(input.caseContext);
  let remaining = MAX_INPUT_CHARACTERS - BECQI_PROMPT.length - caseData.length - input.message.length;
  if (remaining < 0) throw new RequestPreparationError("oversized_context", 413);
  remaining = Math.min(remaining, MAX_HISTORY_CHARACTERS);
  const history: { role: "user" | "assistant"; content: string }[] = [];
  for (const message of [...input.history].reverse()) {
    const content = `${message.caseContextId ? `[Historical case ${message.caseContextId} v${message.caseContextVersion ?? "unknown"}]\n` : "[General conversation]\n"}${message.content}`;
    if (content.length > remaining) break;
    remaining -= content.length; history.unshift({ role: message.role, content });
  }
  return [{ role: "system" as const, content: BECQI_PROMPT }, ...history, { role: "user" as const, content: `${caseData}\n\nCURRENT USER QUESTION:\n${input.message}` }];
}
