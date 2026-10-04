import { mkdir, writeFile } from "node:fs/promises";
import { reviewReport } from "../lib/review/service";
import { resolveLearnTopics } from "../lib/learn/service";
import { getSuggestedReading } from "../lib/learn/suggestedReading";
import { canManageRadiopaedia } from "../lib/radiopaedia/topicMapping";
import { createLatencyTrace, traceStage, withLatencyTrace, type LatencyEvent, type LatencyTrace } from "../lib/latency/trace";
import { LATENCY_FIXTURES } from "../tests/latency/syntheticReports";

type Run = { fixtureId: string; temperature: "cold" | "warm"; iteration: number; requestId: string; totalMs: number; reviewMs: number; learnMs: number; modelCallCount: number; events: LatencyEvent[]; error: string | null };
type Stats = { count: number; mean: number; median: number; p50: number; p90: number; p95: number; min: number; max: number };

async function main() {
const warmRuns = Number(argument("--runs") ?? 3);
if (!Number.isInteger(warmRuns) || warmRuns < 1) throw new Error("--runs must be a positive integer.");
if (process.env.OPENAI_REVIEW_MODEL !== "gpt-5.6-sol") throw new Error(`Latency baseline requires configured gpt-5.6-sol; found ${process.env.OPENAI_REVIEW_MODEL ?? "unset"}.`);
if ((process.env.MOCK_AI ?? "").toLowerCase() === "true") throw new Error("Latency baseline requires MOCK_AI=false.");

const runs: Run[] = [];
console.log(`Becquerel latency baseline: ${process.env.OPENAI_REVIEW_MODEL}, Review reasoning medium, ${LATENCY_FIXTURES.length} synthetic reports × ${warmRuns} warm runs plus one cold run.`);

runs.push(await execute(LATENCY_FIXTURES[0], "cold", 0));
for (const fixture of LATENCY_FIXTURES) {
  for (let iteration = 1; iteration <= warmRuns; iteration++) runs.push(await execute(fixture, "warm", iteration));
}

const completed = runs.filter(run => !run.error);
const reviewStats = stats(completed.map(run => run.reviewMs));
const learnStats = stats(completed.filter(run => run.learnMs > 0).map(run => run.learnMs));
const combinedStats = stats(completed.map(run => run.totalMs));
const stageStats = aggregateStages(completed);
const representative = [...completed].sort((a, b) => a.totalMs - b.totalMs)[Math.floor(completed.length / 2)];
const payload = {
  generatedAt: new Date().toISOString(),
  configuration: { reviewModel: process.env.OPENAI_REVIEW_MODEL, reviewReasoningEffort: "medium", learnModel: process.env.OPENAI_LEARN_MODEL ?? null, learnReasoningEffort: "provider_default", warmRuns, fixtureCount: LATENCY_FIXTURES.length, persistedClinicalContent: false },
  architecture: { review: "client -> /api/review -> auth -> integrity/knowledge preprocessing -> one Review model call -> schema validation/postprocessing -> atomic JSON response -> atomic render", learn: "user opens Learn after Review -> /api/learn -> auth -> cache lookup -> zero or more sequential per-topic Learn generations on misses -> permission query -> catalog check -> concurrent Radiopaedia mapping plus concurrent per-topic embedding/RPC searches -> abstract query -> response -> atomic render", combined: "Review and Learn are sequential in the current UI; Learn begins only when the user selects Learn after Review." },
  limitations: ["The command runs the real server services in-process, so browser-to-server network and React rendering are not included in aggregate runs.", "Development UI instrumentation exposes client marks in window.__BECQUEREL_LATENCY_TRACES__ and Server-Timing headers for real browser measurements.", "OpenAI network transfer and provider inference cannot be separated; the model stage includes both plus SDK response parsing."],
  statistics: { review: reviewStats, learn: learnStats, combined: combinedStats, stages: stageStats },
  representativeRequestId: representative?.requestId ?? null,
  runs,
};

await mkdir("latency-results", { recursive: true });
await writeFile("latency-results/latest.json", `${JSON.stringify(payload, null, 2)}\n`);
await writeFile("latency-results/latest.md", markdown(payload));
await writeFile("latency-results/latest-waterfall.html", waterfallHtml(payload, representative));

console.log(`\nCompleted ${completed.length}/${runs.length} runs.`);
console.log(`Review: mean ${seconds(reviewStats.mean)}, p50 ${seconds(reviewStats.p50)}, p90 ${seconds(reviewStats.p90)}, p95 ${seconds(reviewStats.p95)}.`);
console.log(`Learn: mean ${seconds(learnStats.mean)}, p50 ${seconds(learnStats.p50)}, p90 ${seconds(learnStats.p90)}, p95 ${seconds(learnStats.p95)}.`);
console.log(`Combined: mean ${seconds(combinedStats.mean)}, p50 ${seconds(combinedStats.p50)}, p90 ${seconds(combinedStats.p90)}, p95 ${seconds(combinedStats.p95)}.`);
console.log("Wrote latency-results/latest.json, latest.md, and latest-waterfall.html.");

async function execute(fixture: typeof LATENCY_FIXTURES[number], temperature: Run["temperature"], iteration: number): Promise<Run> {
  const trace = createLatencyTrace("combined");
  let reviewMs = 0; let learnMs = 0; let error: string | null = null;
  try {
    await withLatencyTrace(trace, async () => {
      const reviewStart = trace.now();
      const review = await traceStage("workflow.review", "server", () => reviewReport({ report: fixture.report, options: { secondLook: true, majorEditsOnly: true } }, true));
      reviewMs = trace.now() - reviewStart;
      const keys = [...new Set((review.learnTopics.length ? review.learnTopics.map(topic => topic.topicKey) : review.secondLook.map(item => item.findingKey)).filter(Boolean))].slice(0, 4);
      if (keys.length) {
        const learnStart = trace.now();
        await traceStage("workflow.learn", "server", async () => {
          const learned = await resolveLearnTopics(keys);
          const canManage = await canManageRadiopaedia("latency-benchmark@example.invalid");
          await getSuggestedReading(learned.topics, 3, canManage);
        });
        learnMs = trace.now() - learnStart;
      }
    });
  } catch (caught) { error = caught instanceof Error ? caught.message : "Unknown execution error"; }
  const run: Run = { fixtureId: fixture.id, temperature, iteration, requestId: trace.requestId, totalMs: trace.now(), reviewMs, learnMs, modelCallCount: trace.events.filter(event => event.category === "model").length, events: [...trace.events].sort((a, b) => a.startMs - b.startMs), error };
  console.log(`${fixture.id} ${temperature} #${iteration}: ${error ? `ERROR ${error}` : `${seconds(run.totalMs)} total, ${run.modelCallCount} model call(s)`}`);
  return run;
}

function stats(values: number[]): Stats {
  const sorted = [...values].sort((a, b) => a - b);
  const mean = sorted.length ? sorted.reduce((sum, value) => sum + value, 0) / sorted.length : 0;
  const percentile = (p: number) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)] : 0;
  return { count: sorted.length, mean, median: percentile(.5), p50: percentile(.5), p90: percentile(.9), p95: percentile(.95), min: sorted[0] ?? 0, max: sorted.at(-1) ?? 0 };
}

function aggregateStages(input: Run[]) {
  const groups = new Map<string, number[]>();
  for (const run of input) for (const event of run.events) (groups.get(event.stage) ?? (groups.set(event.stage, []), groups.get(event.stage)!)).push(event.durationMs);
  return [...groups].map(([stage, values]) => ({ stage, ...stats(values) })).sort((a, b) => b.mean - a.mean);
}

function markdown(payload: any) {
  const rows = payload.statistics.stages.map((stage: any) => `| ${stage.stage} | ${stage.count} | ${seconds(stage.mean)} | ${seconds(stage.p50)} | ${seconds(stage.p90)} | ${seconds(stage.p95)} |`);
  const runRows = payload.runs.map((run: Run) => `| ${run.fixtureId} | ${run.temperature} | ${run.iteration} | ${run.requestId} | ${seconds(run.reviewMs)} | ${seconds(run.learnMs)} | ${seconds(run.totalMs)} | ${run.modelCallCount} | ${run.error ?? "—"} |`);
  return `# Becquerel Latency Map\n\nGenerated: ${payload.generatedAt}\n\nNo report, prompt, model output, or PHI is stored in these results.\n\n## Current architecture\n\n- Review: ${payload.architecture.review}\n- Learn: ${payload.architecture.learn}\n- Combined: ${payload.architecture.combined}\n\n## Configuration\n\n- Review model: \`${payload.configuration.reviewModel}\`\n- Review reasoning: \`${payload.configuration.reviewReasoningEffort}\`\n- Learn model: \`${payload.configuration.learnModel}\`\n- Learn reasoning: \`${payload.configuration.learnReasoningEffort}\`\n\n## Totals\n\n| Workflow | Mean | P50 | P90 | P95 | Min | Max |\n|---|---:|---:|---:|---:|---:|---:|\n| Review | ${statCells(payload.statistics.review)} |\n| Learn | ${statCells(payload.statistics.learn)} |\n| Combined | ${statCells(payload.statistics.combined)} |\n\n## Stage statistics\n\n| Stage | Calls | Mean | P50 | P90 | P95 |\n|---|---:|---:|---:|---:|---:|\n${rows.join("\n")}\n\n## Runs\n\n| Fixture | State | Run | Trace | Review | Learn | Combined | Model calls | Error |\n|---|---|---:|---|---:|---:|---:|---:|---|\n${runRows.join("\n")}\n\n## Sequential dependencies\n\n1. Learn starts only after the user opens Learn following Review.\n2. Review preprocessing finishes before the single Review model call; validation and response assembly follow it.\n3. Learn handles cache misses in its existing per-topic loop: recheck, generate, validate, then save.\n4. Radiopaedia permission lookup finishes before Suggested Reading begins.\n5. Suggested Reading checks the catalog before concurrent per-topic RadioGraphics searches and Radiopaedia mapping lookup. Abstract retrieval follows article search.\n\n## Repeated work observed\n\n- Every Learn request repeats the catalog count and permission lookup.\n- A canonical-topic miss causes a second lookup before generation.\n- RadioGraphics performs one embedding and one search RPC per topic.\n- Missing Radiopaedia mappings use lookup, candidate upsert, then refresh.\n\n## Potential optimization areas (not implemented)\n\n- Review inference and Learn generation.\n- Sequential per-topic Learn misses.\n- Repeated permission, catalog, and cache-recheck queries.\n- Per-topic embedding/RPC retrieval and post-search abstract retrieval.\n- Workflow scheduling if Learn should ever begin without a tab click.\n\n## Measurement limits\n\n${payload.limitations.map((item: string) => `- ${item}`).join("\n")}\n`;
}

function waterfallHtml(payload: any, run?: Run) {
  const events = run?.events ?? []; const total = Math.max(run?.totalMs ?? 1, 1);
  const bars = events.map(event => `<div class="row"><span>${escapeHtml(event.stage)}</span><div class="track"><i class="${event.category}" style="left:${event.startMs / total * 100}%;width:${Math.max(event.durationMs / total * 100, .15)}%"></i></div><b>${seconds(event.durationMs)}</b></div>`).join("");
  return `<!doctype html><meta charset="utf-8"><title>Becquerel latency waterfall</title><style>body{font:14px Inter,system-ui;background:#071321;color:#dce8f7;margin:32px}.row{display:grid;grid-template-columns:280px 1fr 90px;gap:12px;align-items:center;margin:7px 0}.track{height:18px;background:#13243a;position:relative;border-radius:4px}.track i{position:absolute;height:100%;border-radius:4px;background:#4d91ff}.track i.model{background:#ffb84d}.track i.database{background:#63d49a}.track i.retrieval{background:#b18cff}.track i.parsing{background:#ff7e8a}b{text-align:right}small{color:#8ca2bd}</style><h1>Becquerel latency waterfall</h1><p>Representative trace <code>${run?.requestId ?? "none"}</code> — ${seconds(total)} total</p><small>Timing metadata only; no clinical content is present.</small>${bars}`;
}

function statCells(value: Stats) { return [value.mean, value.p50, value.p90, value.p95, value.min, value.max].map(seconds).join(" | "); }
function seconds(value: number) { return `${(value / 1000).toFixed(3)}s`; }
function argument(name: string) { const index = process.argv.indexOf(name); return index >= 0 ? process.argv[index + 1] : undefined; }
function escapeHtml(value: string) { return value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]!)); }
}

main().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
