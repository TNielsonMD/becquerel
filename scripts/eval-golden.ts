import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { createRequire } from "node:module";
import type { z } from "zod";
import { FixtureSchema, secondLookGroups } from "./golden-fixture";
import { summarizeMeasurements } from "./golden-summary";
import type { ReviewTelemetry } from "../lib/ai/review";
import type { ReviewModelOutput } from "../lib/ai/schemas/review";
import type { ReviewResponse } from "../lib/types";

const require = createRequire(import.meta.url);
const { loadEnvConfig } = require("@next/env") as typeof import("@next/env");
// Load credentials in memory. Suppress loader diagnostics to avoid leaking file contents.
loadEnvConfig(process.cwd(), true, { info() {}, error() {} });
const args = process.argv.slice(2);
const repeatArg = args.find(a => a.startsWith("--repeat="))?.slice(9);
const repeatCount = repeatArg === undefined ? 1 : Number(repeatArg);
const benchmark = true; // Standard comparison is low/none; repeat is explicit.
const caseArg = args.find(a => a.startsWith("--case="))?.slice(7);
const effortArg = args.find(a => a.startsWith("--effort="))?.slice(9);
const effortsArg = args.find(a => a.startsWith("--efforts="))?.slice(10);
const labelArg = args.find(a => a.startsWith("--label="))?.slice(8);
type BenchmarkEffort = "none" | "low" | "medium" | "high";
const requestedEfforts = effortsArg?.split(",") as BenchmarkEffort[] | undefined;
const configurations: readonly BenchmarkEffort[] = effortArg ? [effortArg as BenchmarkEffort] : requestedEfforts ?? (repeatArg !== undefined ? ["medium", "low", "none"] as const : ["low", "none"] as const);
const options = { secondLook: true, majorEditsOnly: true };
// Standard USD per million tokens, verified 2026-09-30. Update when prices change.
// https://developers.openai.com/api/docs/models/gpt-5.6-luna
// https://developers.openai.com/api/docs/models/gpt-5.6-sol
function estimateCost(t: ReviewTelemetry) {
  if (t.inputTokens === null || t.outputTokens === null) {
    return { usd: null, note: "Pricing or token usage unavailable for this model.", ratesPerMillion: null };
  }
  const long = t.inputTokens > 272_000;
  const rates = /^gpt-5\.6-luna(?:-|$)/.test(t.model)
    ? { input: long ? .4 : .2, cachedInput: long ? .04 : .02, output: long ? 1.8 : 1.2 }
    : /^gpt-5\.6-sol(?:-|$)/.test(t.model)
      ? { input: long ? 8 : 4, cachedInput: long ? .8 : .4, output: long ? 30 : 20 }
      : null;
  if (!rates) return { usd: null, note: "Pricing or token usage unavailable for this model.", ratesPerMillion: null };
  const cached = t.cachedInputTokens ?? 0;
  return {
    usd: ((t.inputTokens - cached) * rates.input + cached * rates.cachedInput + t.outputTokens * rates.output) / 1_000_000,
    normalizedUncachedUsd: (t.inputTokens * rates.input + t.outputTokens * rates.output) / 1_000_000,
    ratesPerMillion: rates,
    note: "Standard token estimate; output includes reasoning tokens (not charged twice). Excludes special service tiers, cache-write fees, and account-specific adjustments.",
  };
}

type Result = {
  run: number;
  manualReview: { mustCatch: { concept: string; assessment: null }[]; secondLookConceptGroups: (ReturnType<typeof secondLookGroups>[number] & { assessment: null })[] };
  id: string; expectations: Omit<z.infer<typeof FixtureSchema>, "id" | "report">;
  executionStatus: "completed" | "error"; schemaValid: boolean; clinicalAssessment: "manual_review_required";
  latencyMs: number; model: string; inputTokens: number | null; outputTokens: number | null;
  reasoningTokens: number | null; cachedInputTokens: number | null;
  estimatedApiCost: ReturnType<typeof estimateCost>;
  secondLook: ReviewResponse["secondLook"]; edits: ReviewResponse["edits"]; impression: string[]; learnTopics: ReviewResponse["learnTopics"];
  reasoningEffort?: BenchmarkEffort;
  modelOutput: ReviewModelOutput | null;
  error?: string;
};
const jsonBlock = (value: unknown) => "```json\n" + JSON.stringify(value, null, 2) + "\n```";

async function main() {
  if (effortArg && !["high", "medium", "low", "none"].includes(effortArg)) throw new Error("Invalid reasoning effort.");
  if (requestedEfforts && (!requestedEfforts.length || requestedEfforts.some(effort => !["high", "medium", "low", "none"].includes(effort)))) throw new Error("Invalid reasoning effort list.");
  if (labelArg && !/^[a-z0-9-]+$/.test(labelArg)) throw new Error("Invalid result label.");
  if (!Number.isSafeInteger(repeatCount) || repeatCount < 1) throw new Error("Repeat count must be a positive integer.");
  if (!process.env.OPENAI_API_KEY || !process.env.OPENAI_REVIEW_MODEL) throw new Error("Set OPENAI_API_KEY and OPENAI_REVIEW_MODEL in .env.local.");
  const reviewModel = process.env.OPENAI_REVIEW_MODEL;
  const root = process.cwd();
  const files = (await readdir(path.join(root, "tests/golden"))).filter(f => f.endsWith(".json")).sort();
  if (!files.length) throw new Error("No golden JSON fixtures found.");
  // Validate all fixtures before spending tokens. No report text is logged.
  const allFixtures = await Promise.all(files.map(async file => FixtureSchema.parse(JSON.parse(await readFile(path.join(root, "tests/golden", file), "utf8")))));
  const fixtures = caseArg ? allFixtures.filter(f => f.id === caseArg) : allFixtures;
  if (!fixtures.length) throw new Error("Requested case was not found.");
  if (new Set(fixtures.map(f => f.id)).size !== fixtures.length) throw new Error("Fixture IDs must be unique.");
  const { reviewReport } = await import("../lib/review/service");
  const results: Result[] = [];
  for (const fixture of fixtures) {
    for (const reasoningEffort of configurations) {
    for (let run = 1; run <= repeatCount; run++) {
      let telemetry: ReviewTelemetry = { model: reviewModel, inputTokens: null, outputTokens: null, cachedInputTokens: null, reasoningTokens: null };
      const started = performance.now();
      let output: ReviewResponse | undefined;
      let modelOutput: ReviewModelOutput | null = null;
      let error: string | undefined;
      try {
        // Same pipeline as /api/review; force real AI even when MOCK_AI=true.
        // No Learn, feedback, HTTP app request, or Supabase persistence is invoked.
        output = await reviewReport({ report: fixture.report, options }, true, t => { telemetry = t; }, {
          ...(benchmark ? { model: reviewModel, reasoningEffort: reasoningEffort as never } : {}),
          onModelOutput: raw => { modelOutput = raw; },
        });
      } catch (cause) {
        // Never persist raw SDK errors, which may include report text or request headers.
        const status = typeof cause === "object" && cause !== null && "status" in cause ? Number(cause.status) : NaN;
        error = Number.isFinite(status) ? `Review request failed (HTTP ${status}).` : "Review execution failed; check network, credentials, model access, and response schema.";
      }
      const { report: _report, id: _id, ...expectations } = fixture;
      const { mustCatch } = fixture;
      results.push({ run, manualReview: {
        mustCatch: mustCatch.map(concept => ({ concept, assessment: null })),
        secondLookConceptGroups: secondLookGroups(fixture).map(group => ({ ...group, assessment: null })),
      }, id: fixture.id, expectations,
        executionStatus: error ? "error" : "completed", schemaValid: !error && Boolean(modelOutput), clinicalAssessment: "manual_review_required",
        reasoningEffort, modelOutput,
        latencyMs: Math.round(performance.now() - started), ...telemetry,
        estimatedApiCost: estimateCost(telemetry), secondLook: output?.secondLook ?? [], edits: output?.edits ?? [], impression: output?.impression ?? [], learnTopics: output?.learnTopics ?? [], ...(error ? { error } : {}),
      });
      console.log(`${fixture.id}: ${reasoningEffort ?? "default"} run ${run}/${repeatCount} ${error ? "execution error" : "completed"}.`);
    }
    }
  }
  const generatedAt = new Date().toISOString();
  const summaries = fixtures.flatMap(f => configurations.map(effort => ({ id: f.id, reasoningEffort: effort ?? "default",
    ...summarizeMeasurements(results.filter(r => r.id === f.id && r.reasoningEffort === effort)),
  })));
  const pricingSource = /^gpt-5\.6-luna(?:-|$)/.test(reviewModel)
    ? "https://developers.openai.com/api/docs/models/gpt-5.6-luna"
    : /^gpt-5\.6-sol(?:-|$)/.test(reviewModel)
      ? "https://developers.openai.com/api/docs/models/gpt-5.6-sol"
      : null;
  const document = { generatedAt, repeatCount, runOrder: `sequential, grouped by effort: ${configurations.join("/")}`, statisticsMethod: "Completed runs only; median averages middle values; p90 uses nearest rank; mean cost uses available estimates only.", summaries, options, clinicalAssessment: "manual_review_required", pricingSource, results };
  const comparison = [
    "## Configuration comparison", "",
    "| Case | Effort | Run | Model | Status | Latency (ms) | Input | Cached input | Output | Reasoning | Estimated USD |",
    "| --- | --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...results.map(r => `| ${r.id} | ${r.reasoningEffort ?? "default"} | ${r.run} | ${r.model} | ${r.executionStatus} | ${r.latencyMs} | ${r.inputTokens ?? "N/A"} | ${r.cachedInputTokens ?? "N/A"} | ${r.outputTokens ?? "N/A"} | ${r.reasoningTokens ?? "N/A"} | ${r.estimatedApiCost.usd?.toFixed(6) ?? "N/A"} |`), "",
    `${repeatCount} sequential run(s) per configuration, grouped in ${configurations.join("/")} order. Cache hits and service variability can affect latency and cost; these are observations, not clinical rankings.`, "",
  ];
  const aggregate = ["## Latency and cost summary", "",
    "| Case | Effort | Completed / attempted | Median ms | Min ms | Max ms | p90 ms | Mean USD |",
    "| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |",
    ...summaries.map(s => `| ${s.id} | ${s.reasoningEffort} | ${s.completed}/${s.attempted} | ${s.medianLatencyMs ?? "N/A"} | ${s.minLatencyMs ?? "N/A"} | ${s.maxLatencyMs ?? "N/A"} | ${s.p90LatencyMs ?? "N/A"} | ${s.meanCostUsd?.toFixed(6) ?? "N/A"} |`), "",
    "Statistics exclude execution errors. p90 uses nearest rank; with five runs it equals the maximum. Mean cost includes only available estimates; sample counts are in JSON.", "",
  ];
  const cell = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\|/g, "&#124;").replace(/\r?\n/g, "<br>");
  const manual = fixtures.flatMap(f => [
    `## Manual-review comparison: ${f.id}`, "",
    "No concept is automatically marked present, absent, or clinically correct. Compare the verbatim evidence below, then fill the blank assessment cells yourself. Each required group is expected individually; optional groups need not appear; the alternative list requires at least one group when nonempty.", "",
    ...[...f.mustCatch.map((concept, i) => ({ concept, kind: "edit" as const, label: `Must catch ${i + 1}` })),
      ...secondLookGroups(f).map(group => ({ concept: group.acceptable.join("; "), kind: "secondLook" as const, label: `Second Look ${group.requirement}: ${group.concept}` }))].flatMap(c => [
      `### ${c.label}: ${c.concept}`, "",
      "| Effort | Run | Status | Verbatim output to inspect | Manual assessment |",
      "| --- | ---: | --- | --- | --- |",
      ...results.filter(r => r.id === f.id).map(r => {
        const evidence = c.kind === "edit" ? [...r.edits.map(e => `Edit — ${e.section}: Original: ${e.originalText} Suggested: ${e.replacementText} Why: ${e.why}`), ...r.impression.map(i => `Impression — ${i}`)] : r.secondLook.map(i => `${i.title}: ${i.reason}`);
        return `| ${r.reasoningEffort ?? "default"} | ${r.run} | ${r.executionStatus} | ${evidence.map(cell).join("<br><br>") || "No output"} | — |`;
      }), "",
    ]),
  ]);
  const markdown = ["# Golden review evaluation", "", `Generated: ${generatedAt}`, "", "For manual radiologist review. No automatic clinical pass/fail is assigned. Execution status describes only whether the API request completed.", "", ...(benchmark ? [...aggregate, ...comparison, ...manual] : []), ...results.flatMap(r => [
    `## ${r.id} (${r.reasoningEffort ?? "default"}, run ${r.run})`, "", `Execution: ${r.executionStatus} | Model: ${r.model} | Latency: ${r.latencyMs} ms`, "",
    `Input tokens: ${r.inputTokens ?? "unavailable"} | Cached input: ${r.cachedInputTokens ?? "unavailable"} | Output tokens: ${r.outputTokens ?? "unavailable"} | Reasoning tokens: ${r.reasoningTokens ?? "unavailable"}`, "",
    `Estimated API cost (USD): ${r.estimatedApiCost.usd === null ? "unavailable" : "$" + r.estimatedApiCost.usd.toFixed(6)}`, "", r.estimatedApiCost.note, "",
    ...(r.error ? [r.error, ""] : []), "### Expectations", "", jsonBlock(r.expectations), "", "### Second Look", "", jsonBlock(r.secondLook), "", "### Edits", "", jsonBlock(r.edits), "", "### Impression", "", jsonBlock(r.impression), "", "### Full model output", "", jsonBlock(r.modelOutput), "",
  ])].join("\n");
  const dir = path.join(root, "tests/results");
  await mkdir(dir, { recursive: true });
  const basename = labelArg ?? (repeatCount > 1 ? "repeat-benchmark" : benchmark ? "benchmark" : "latest");
  await writeFile(path.join(dir, `${basename}.json`), JSON.stringify(document, null, 2) + "\n");
  await writeFile(path.join(dir, `${basename}.md`), markdown);
  const errors = results.filter(r => r.executionStatus === "error").length;
  console.log(`Golden evaluation: ${results.length - errors}/${results.length} requests completed; ${errors} execution errors. Manual clinical review required.`);
  console.log(`Local results: tests/results/${basename}.md and tests/results/${basename}.json`);
  if (errors) process.exitCode = 1;
}
main().catch(() => { console.error("Golden evaluation could not start. Check fixture schema, unique IDs, local credentials, and model configuration. No clinical assessment made."); process.exitCode = 1; });
