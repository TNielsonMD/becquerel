import { mkdir, readFile, writeFile } from "node:fs/promises";
import { generateImpressionOnly } from "../lib/impression/service";
import { createLatencyTrace, withLatencyTrace, type LatencyEvent } from "../lib/latency/trace";
import { LATENCY_FIXTURES } from "../tests/latency/syntheticReports";
import { impressionConfiguration } from "../lib/ai/impression";

type Run = {
  fixtureId: string; iteration: number; requestId: string; model: string; reasoningEffort: string;
  serverDurationMs: number; modelDurationMs: number; clientEndToEndMs: null;
  inputTokens: number | null; cachedInputTokens: number | null; outputTokens: number | null; reasoningTokens: number | null;
  events: LatencyEvent[]; error: string | null;
};
type Stats = { count: number; mean: number; p50: number; p90: number; p95: number; min: number; max: number };

async function main() {
  if ((process.env.MOCK_AI ?? "").toLowerCase() === "true") throw new Error("Impression benchmark requires MOCK_AI=false.");
  const configuration = impressionConfiguration();
  const repetitions = Number(argument("--runs") ?? 5);
  if (!Number.isInteger(repetitions) || repetitions < 1) throw new Error("--runs must be a positive integer.");
  const runs: Run[] = [];
  console.log(`Impression Only benchmark: ${configuration.model}, ${configuration.reasoningEffort} reasoning, ${LATENCY_FIXTURES.length * repetitions} synthetic requests.`);
  for (const fixture of LATENCY_FIXTURES) for (let iteration = 1; iteration <= repetitions; iteration++) {
    const trace = createLatencyTrace("impression"); let error: string | null = null;
    try { await withLatencyTrace(trace, () => generateImpressionOnly(fixture.report, true)); }
    catch (caught) { error = caught instanceof Error ? caught.message : "Unknown error"; }
    const modelEvent = trace.events.find(event => event.category === "model");
    const numberValue = (key: string) => typeof modelEvent?.metadata?.[key] === "number" ? modelEvent.metadata[key] as number : null;
    const run: Run = {
      fixtureId: fixture.id, iteration, requestId: trace.requestId, model: configuration.model, reasoningEffort: configuration.reasoningEffort,
      serverDurationMs: trace.now(), modelDurationMs: modelEvent?.durationMs ?? 0, clientEndToEndMs: null,
      inputTokens: numberValue("inputTokens"), cachedInputTokens: numberValue("cachedInputTokens"), outputTokens: numberValue("outputTokens"), reasoningTokens: numberValue("reasoningTokens"),
      events: [...trace.events], error,
    };
    runs.push(run);
    console.log(`${fixture.id} #${iteration}: ${(run.serverDurationMs / 1000).toFixed(2)}s${error ? ` ERROR ${error}` : ""}`);
  }
  const completed = runs.filter(run => !run.error);
  const latency = stats(completed.map(run => run.serverDurationMs));
  const underFive = completed.filter(run => run.serverDurationMs < 5_000).length;
  const payload = {
    generatedAt: new Date().toISOString(), configuration, reportContentPersisted: false,
    measurementBoundary: "In-process production Impression service: model request, SDK parse, schema validation, and response postprocessing. Browser network and React render are not available in this harness, so clientEndToEndMs remains null per run.",
    statistics: { latency, requestsUnderFiveSeconds: underFive, percentUnderFiveSeconds: completed.length ? underFive / completed.length * 100 : 0,
      meanInputTokens: mean(completed.map(run => run.inputTokens)), meanCachedInputTokens: mean(completed.map(run => run.cachedInputTokens)), meanOutputTokens: mean(completed.map(run => run.outputTokens)), meanReasoningTokens: mean(completed.map(run => run.reasoningTokens)) },
    fullReviewReference: await fullReviewReference(), runs,
  };
  await mkdir("latency-results", { recursive: true });
  await writeFile("latency-results/impression-latest.json", `${JSON.stringify(payload, null, 2)}\n`);
  await writeFile("latency-results/impression-latest.md", markdown(payload));
  console.log(`Completed ${completed.length}/${runs.length}: mean ${seconds(latency.mean)}, P50 ${seconds(latency.p50)}, P90 ${seconds(latency.p90)}, P95 ${seconds(latency.p95)}, max ${seconds(latency.max)}; ${payload.statistics.percentUnderFiveSeconds.toFixed(1)}% under 5s.`);
}

function stats(values: number[]): Stats { const sorted = [...values].sort((a,b) => a-b); const percentile = (p:number) => sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)] ?? 0; return { count: sorted.length, mean: sorted.length ? sorted.reduce((a,b)=>a+b,0)/sorted.length : 0, p50: percentile(.5), p90: percentile(.9), p95: percentile(.95), min: sorted[0] ?? 0, max: sorted.at(-1) ?? 0 }; }
function mean(values: Array<number | null>) { const usable = values.filter((value): value is number => value !== null); return usable.length ? usable.reduce((a,b)=>a+b,0)/usable.length : null; }
function seconds(value:number) { return `${(value/1000).toFixed(3)}s`; }
function argument(name:string) { const index = process.argv.indexOf(name); return index >= 0 ? process.argv[index+1] : undefined; }
async function fullReviewReference() { try { const raw = JSON.parse(await readFile("latency-results/review-tail-latest.json", "utf8")); return { source: "latency-results/review-tail-latest.json", statistics: raw.overall ?? null, configuration: raw.configuration ?? null }; } catch { return null; } }
function markdown(payload:any) { const s = payload.statistics; const l = s.latency; return `# Becquerel Impression Only latency\n\nGenerated ${payload.generatedAt}. Synthetic reports only; no report content or model output is stored.\n\n- Model: \`${payload.configuration.model}\`\n- Reasoning: \`${payload.configuration.reasoningEffort}\`\n- Requests: ${l.count}\n- Mean: ${seconds(l.mean)}\n- P50: ${seconds(l.p50)}\n- P90: ${seconds(l.p90)}\n- P95: ${seconds(l.p95)}\n- Maximum: ${seconds(l.max)}\n- Under 5 seconds: ${s.requestsUnderFiveSeconds}/${l.count} (${s.percentUnderFiveSeconds.toFixed(1)}%)\n- Mean input tokens: ${format(s.meanInputTokens)}\n- Mean cached input tokens: ${format(s.meanCachedInputTokens)}\n- Mean output tokens: ${format(s.meanOutputTokens)}\n- Mean reasoning tokens: ${format(s.meanReasoningTokens)}\n\n## Measurement boundary\n\n${payload.measurementBoundary}\n\n## Full Review reference\n\n${payload.fullReviewReference ? `Existing saved Full Review result: ${JSON.stringify(payload.fullReviewReference.statistics)}` : "No existing Full Review benchmark result was available."}\n`; }
function format(value:number|null) { return value === null ? "N/A" : value.toFixed(1); }

main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
