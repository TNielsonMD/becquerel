import { mkdir, writeFile } from "node:fs/promises";
import { reviewReport } from "../lib/review/service";
import { createLatencyTrace, traceStage, withLatencyTrace, type LatencyEvent } from "../lib/latency/trace";
import { LATENCY_FIXTURES, type LatencyFixture } from "../tests/latency/syntheticReports";

type Run = {
  runId: string; fixtureId: string; repetition: number; temperature: "cold" | "warm"; timestamp: string;
  reportCharacters: number; reportWords: number; model: string | null; reasoningEffort: string | null;
  inputTokens: number | null; cachedInputTokens: number | null; outputTokens: number | null; reasoningTokens: number | null; totalTokens: number | null;
  modelDurationMs: number; serverDurationMs: number; clientEndToEndMs: null; schemaParsingMs: number; renderingMs: null;
  applicationOverheadMs: number; modelFraction: number; httpStatus: number; retryCount: number; timeoutCount: number; retryReasons: string[];
  coldWarm: "cold" | "warm"; error: string | null; events: LatencyEvent[];
};
type Summary = { count: number; mean: number; median: number; p50: number; p75: number; p90: number; p95: number; min: number; max: number; standardDeviation: number };

async function main() {
  if (process.env.OPENAI_REVIEW_MODEL !== "gpt-5.6-sol") throw new Error(`Expected gpt-5.6-sol, found ${process.env.OPENAI_REVIEW_MODEL ?? "unset"}.`);
  if ((process.env.MOCK_AI ?? "").toLowerCase() === "true") throw new Error("Set MOCK_AI=false.");
  const runs: Run[] = [];
  console.log("Review tail benchmark: one cold call, 60 warm matrix calls, and 12 additional same-input variance calls.");
  runs.push(await execute(LATENCY_FIXTURES[0], 0, "cold"));
  for (const fixture of LATENCY_FIXTURES) for (let repetition = 1; repetition <= 6; repetition++) runs.push(await execute(fixture, repetition, "warm"));
  for (const id of ["short-ct-abdomen-pelvis", "oncology-case", "complex-multisystem-case"]) {
    const fixture = LATENCY_FIXTURES.find(item => item.id === id)!;
    for (let repetition = 7; repetition <= 10; repetition++) runs.push(await execute(fixture, repetition, "warm"));
  }

  const successful = runs.filter(run => !run.error);
  const sorted = [...successful].sort((a, b) => a.serverDurationMs - b.serverDurationMs);
  const groups = {
    fastest10: describeGroup(sorted.slice(0, Math.max(1, Math.ceil(sorted.length * .1)))),
    fastest25: describeGroup(sorted.slice(0, Math.max(1, Math.ceil(sorted.length * .25)))),
    median50: describeGroup(sorted.slice(Math.floor(sorted.length * .25), Math.ceil(sorted.length * .75))),
    slowest25: describeGroup(sorted.slice(Math.floor(sorted.length * .75))),
    slowest10: describeGroup(sorted.slice(Math.floor(sorted.length * .9))),
    rest: describeGroup(sorted.slice(0, Math.floor(sorted.length * .9))),
  };
  const correlations = {
    reportCharactersToLatency: correlation(successful, "reportCharacters"), reportWordsToLatency: correlation(successful, "reportWords"),
    inputTokensToLatency: correlation(successful, "inputTokens"), cachedInputTokensToLatency: correlation(successful, "cachedInputTokens"),
    outputTokensToLatency: correlation(successful, "outputTokens"), reasoningTokensToLatency: correlation(successful, "reasoningTokens"), totalTokensToLatency: correlation(successful, "totalTokens"),
  };
  const sameInput = ["short-ct-abdomen-pelvis", "oncology-case", "complex-multisystem-case"].map(fixtureId => ({ fixtureId, ...stats(successful.filter(run => run.fixtureId === fixtureId && run.temperature === "warm").map(run => run.serverDurationMs)) }));
  const overall = stats(runs.map(run => run.serverDurationMs));
  const underTarget = runs.filter(run => run.serverDurationMs < 10_000).length;
  const requiredBelowTarget = Math.ceil(.9 * runs.length);
  const result = {
    generatedAt: new Date().toISOString(), configuration: { model: process.env.OPENAI_REVIEW_MODEL, reasoningEffort: "medium", sdkMaxRetries: 2, sdkTimeoutMs: 600_000, reportContentPersisted: false },
    architecture: "Review click -> authentication/database -> preprocessing -> one gpt-5.6-sol call -> schema validation/postprocessing -> atomic JSON -> React render. The benchmark isolates Review and invokes the production Review service with identical prompt/schema/model settings.",
    measurementBoundary: { serverHarness: "Includes report preprocessing, model call, SDK structured response parsing, schema validation, and Review postprocessing.", browser: "Client end-to-end and rendering are null per run because the authenticated browser path cannot be automated from the standalone runner. The prior representative browser trace measured 23–36 ms local network/unattributed overhead and 20 ms rendering for Review; these values are not imputed into individual runs." },
    overall, target: { p90Ms: 10_000, currentP90Ms: overall.p90, gapMs: overall.p90 - 10_000, belowTarget: underTarget, total: runs.length, requiredBelowTarget, additionalRequestsThatMustMoveBelowTarget: Math.max(0, requiredBelowTarget - underTarget) },
    correlations, groups, sameInput, slowest10: [...sorted].reverse().slice(0, 10),
    retryAnalysis: { totalRetries: runs.reduce((sum, run) => sum + run.retryCount, 0), requestsWithRetries: runs.filter(run => run.retryCount > 0).length, totalTimeouts: runs.reduce((sum, run) => sum + run.timeoutCount, 0), failedRequests: runs.filter(run => run.error).length },
    runs,
  };
  await mkdir("latency-results", { recursive: true });
  await writeFile("latency-results/review-tail-latest.json", `${JSON.stringify(result, null, 2)}\n`);
  await writeFile("latency-results/review-tail-latest.md", report(result));
  await writeFile("latency-results/review-tail-plots.html", plots(result));
  console.log(`Completed ${runs.length} calls: p50 ${sec(overall.p50)}, p90 ${sec(overall.p90)}, p95 ${sec(overall.p95)}, max ${sec(overall.max)}.`);
  console.log("Wrote review-tail-latest.json, review-tail-latest.md, and review-tail-plots.html.");
}

async function execute(fixture: LatencyFixture, repetition: number, temperature: Run["temperature"]): Promise<Run> {
  const trace = createLatencyTrace("review"); let error: string | null = null; let status = 200;
  try { await withLatencyTrace(trace, () => traceStage("review.request_total", "server", () => reviewReport({ report: fixture.report, options: { secondLook: true, majorEditsOnly: true } }, true))); }
  catch (caught) { error = caught instanceof Error ? caught.message : "Unknown error"; status = 500; }
  const model = trace.events.find(event => event.stage === "review.sol_api_and_sdk_parse");
  const parse = trace.events.find(event => event.stage === "review.schema_validation");
  const total = trace.now(); const value = (name: string) => typeof model?.metadata?.[name] === "number" ? model.metadata[name] as number : null;
  const run: Run = { runId: trace.requestId, fixtureId: fixture.id, repetition, temperature, timestamp: trace.startedAt,
    reportCharacters: fixture.report.length, reportWords: fixture.report.trim().split(/\s+/).length, model: typeof model?.metadata?.model === "string" ? model.metadata.model : null,
    reasoningEffort: typeof model?.metadata?.reasoningEffort === "string" ? model.metadata.reasoningEffort : null,
    inputTokens: value("inputTokens"), cachedInputTokens: value("cachedInputTokens"), outputTokens: value("outputTokens"), reasoningTokens: value("reasoningTokens"), totalTokens: value("totalTokens"),
    modelDurationMs: model?.durationMs ?? 0, serverDurationMs: total, clientEndToEndMs: null, schemaParsingMs: parse?.durationMs ?? 0, renderingMs: null,
    applicationOverheadMs: Math.max(0, total - (model?.durationMs ?? 0)), modelFraction: total ? (model?.durationMs ?? 0) / total : 0,
    httpStatus: status, retryCount: trace.diagnostics.sdkRetries, timeoutCount: trace.diagnostics.sdkTimeouts, retryReasons: trace.diagnostics.sdkRetryReasons,
    coldWarm: temperature, error, events: [...trace.events].sort((a, b) => a.startMs - b.startMs) };
  console.log(`${fixture.id} ${temperature} #${repetition}: ${sec(total)}${error ? ` ERROR ${error}` : ""}, reasoning ${run.reasoningTokens ?? "N/A"}, retries ${run.retryCount}`);
  return run;
}

function stats(values: number[]): Summary { const a = [...values].sort((x, y) => x - y); const p = (q: number) => a[Math.min(a.length - 1, Math.ceil(q * a.length) - 1)] ?? 0; const mean = a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0; return { count: a.length, mean, median: p(.5), p50: p(.5), p75: p(.75), p90: p(.9), p95: p(.95), min: a[0] ?? 0, max: a.at(-1) ?? 0, standardDeviation: a.length ? Math.sqrt(a.reduce((sum, value) => sum + (value - mean) ** 2, 0) / a.length) : 0 }; }
function describeGroup(runs: Run[]) { const avg = (key: keyof Run) => runs.length ? runs.reduce((sum, run) => sum + (Number(run[key]) || 0), 0) / runs.length : 0; return { count: runs.length, latency: stats(runs.map(run => run.serverDurationMs)), averages: { reportCharacters: avg("reportCharacters"), reportWords: avg("reportWords"), inputTokens: avg("inputTokens"), cachedInputTokens: avg("cachedInputTokens"), outputTokens: avg("outputTokens"), reasoningTokens: avg("reasoningTokens"), totalTokens: avg("totalTokens"), modelDurationMs: avg("modelDurationMs"), applicationOverheadMs: avg("applicationOverheadMs"), retries: avg("retryCount"), modelFraction: avg("modelFraction") } }; }
function correlation(runs: Run[], key: keyof Run) { const pairs = runs.flatMap(run => typeof run[key] === "number" ? [[Number(run[key]), run.serverDurationMs] as const] : []); if (pairs.length < 2) return null; const mx = pairs.reduce((s, p) => s + p[0], 0) / pairs.length, my = pairs.reduce((s, p) => s + p[1], 0) / pairs.length; const numerator = pairs.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0); const denominator = Math.sqrt(pairs.reduce((s, p) => s + (p[0] - mx) ** 2, 0) * pairs.reduce((s, p) => s + (p[1] - my) ** 2, 0)); return denominator ? numerator / denominator : 0; }

function report(d: any) { const slow = d.slowest10.map((run: Run, i: number) => `| ${i + 1} | ${run.fixtureId} | ${sec(run.serverDurationMs)} | ${sec(run.modelDurationMs)} | ${run.inputTokens ?? "N/A"} | ${run.cachedInputTokens ?? "N/A"} | ${run.outputTokens ?? "N/A"} | ${run.reasoningTokens ?? "N/A"} | ${run.reportCharacters} | ${run.retryCount} | ${run.temperature} |`).join("\n"); const cmp = (name: string, a: any, b: any) => `| ${name} | ${fmt(a)} | ${fmt(b)} |`; const rest = d.groups.rest, tail = d.groups.slowest10;
  return `# Becquerel Review Tail Latency Report\n\nGenerated ${d.generatedAt}. Technical metadata only; no report text, prompts, clinical output, or PHI is stored.\n\n## 1. Current baseline\n\n| Mean | P50 | P75 | P90 | P95 | Max |\n|---:|---:|---:|---:|---:|---:|\n| ${sec(d.overall.mean)} | ${sec(d.overall.p50)} | ${sec(d.overall.p75)} | ${sec(d.overall.p90)} | ${sec(d.overall.p95)} | ${sec(d.overall.max)} |\n\n## 2. Target\n\nP90 < 10 seconds. Current gap: ${sec(d.target.gapMs)}. ${d.target.belowTarget}/${d.target.total} calls are below 10 seconds; at least ${d.target.requiredBelowTarget} must be below target, requiring ${d.target.additionalRequestsThatMustMoveBelowTarget} additional calls to move below 10 seconds in this sample.\n\n## 3. Slowest 10 requests\n\n| Rank | Fixture | Total | Model | Input | Cached | Output | Reasoning | Chars | Retries | State |\n|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---|\n${slow}\n\n## 4. Rest versus slowest 10%\n\n| Metric | Rest | Slowest 10% |\n|---|---:|---:|\n${cmp("P50 latency", sec(rest.latency.p50), sec(tail.latency.p50))}\n${cmp("Mean latency", sec(rest.latency.mean), sec(tail.latency.mean))}\n${cmp("Input tokens", rest.averages.inputTokens.toFixed(1), tail.averages.inputTokens.toFixed(1))}\n${cmp("Cached tokens", rest.averages.cachedInputTokens.toFixed(1), tail.averages.cachedInputTokens.toFixed(1))}\n${cmp("Output tokens", rest.averages.outputTokens.toFixed(1), tail.averages.outputTokens.toFixed(1))}\n${cmp("Reasoning tokens", rest.averages.reasoningTokens.toFixed(1), tail.averages.reasoningTokens.toFixed(1))}\n${cmp("Report characters", rest.averages.reportCharacters.toFixed(1), tail.averages.reportCharacters.toFixed(1))}\n${cmp("Model duration", sec(rest.averages.modelDurationMs), sec(tail.averages.modelDurationMs))}\n${cmp("Application overhead", sec(rest.averages.applicationOverheadMs), sec(tail.averages.applicationOverheadMs))}\n${cmp("Retries", rest.averages.retries.toFixed(2), tail.averages.retries.toFixed(2))}\n\n## 5. Token and report-length correlations\n\n| Metric → latency | Pearson r |\n|---|---:|\n${Object.entries(d.correlations).map(([key, value]) => `| ${key} | ${value === null ? "N/A" : Number(value).toFixed(3)} |`).join("\n")}\n\nCorrelation does not establish causation.\n\n## 6. Same-input variance\n\n| Fixture | Runs | Mean | P50 | P90 | P95 | Min | Max | Standard deviation |\n|---|---:|---:|---:|---:|---:|---:|---:|---:|\n${d.sameInput.map((item: any) => `| ${item.fixtureId} | ${item.count} | ${sec(item.mean)} | ${sec(item.p50)} | ${sec(item.p90)} | ${sec(item.p95)} | ${sec(item.min)} | ${sec(item.max)} | ${sec(item.standardDeviation)} |`).join("\n")}\n\n## 7. Retry and timeout evidence\n\n- SDK default maximum retries: 2.\n- SDK default timeout: 600 seconds.\n- Observed retries: ${d.retryAnalysis.totalRetries} across ${d.retryAnalysis.requestsWithRetries} requests.\n- Observed timeouts: ${d.retryAnalysis.totalTimeouts}.\n- Failed requests: ${d.retryAnalysis.failedRequests}.\n\n## 8. Model versus application\n\nThe per-run model fraction and application overhead are included in JSON. The standalone runner cannot honestly supply authenticated browser network/render numbers for every call, so those fields remain null rather than being estimated. The prior representative browser Review trace measured roughly 23 ms local network/unattributed time and 20 ms render time.\n\n## 9. Distribution and scatter plots\n\nOpen \`review-tail-plots.html\` for the histogram, token scatter plots, and fast/median/slow/extreme waterfalls.\n`;
}

function plots(d: any) { const runs: Run[] = d.runs; const max = Math.max(...runs.map(r => r.serverDurationMs), 10_000); const histogram = Array.from({ length: Math.ceil(max / 2500) }, (_, i) => ({ from: i * 2500, to: (i + 1) * 2500, count: runs.filter(r => r.serverDurationMs >= i * 2500 && r.serverDurationMs < (i + 1) * 2500).length })); const scatters: Array<[string, keyof Run]> = [["Input tokens", "inputTokens"], ["Reasoning tokens", "reasoningTokens"], ["Output tokens", "outputTokens"], ["Total tokens", "totalTokens"]]; const sorted = [...runs].sort((a,b)=>a.serverDurationMs-b.serverDurationMs); const examples = [sorted[0], sorted[Math.floor(sorted.length/2)], sorted[Math.floor(sorted.length*.9)], sorted.at(-1)!];
  const scatter = ([label,key]: [string,keyof Run]) => { const vals = runs.map(r=>Number(r[key])||0), xmax=Math.max(...vals,1); return `<section><h2>${label} vs latency</h2><svg viewBox="0 0 640 260">${runs.map((r,i)=>`<circle cx="${30+(vals[i]/xmax)*590}" cy="${230-(r.serverDurationMs/max)*200}" r="4"><title>${r.fixtureId}: ${vals[i]}, ${sec(r.serverDurationMs)}</title></circle>`).join("")}<line x1="30" y1="230" x2="620" y2="230"/><line x1="30" y1="30" x2="30" y2="230"/></svg></section>`; };
  return `<!doctype html><meta charset="utf-8"><title>Becquerel Review tail plots</title><style>body{font:14px Inter,system-ui;background:#071321;color:#dce8f7;margin:32px;max-width:1100px}section{background:#0d1c30;padding:20px;margin:18px 0;border-radius:12px}svg{width:100%;background:#12243b;border-radius:8px}circle{fill:#65a2ff;opacity:.72}line{stroke:#8ba2bd}.hist{display:flex;align-items:end;height:260px;gap:5px}.bar{background:#4d91ff;min-width:12px;flex:1;position:relative}.target{color:#ffbd59}.wf{display:grid;grid-template-columns:180px 1fr 90px;gap:10px;margin:8px}.track{background:#172a43;height:18px;position:relative}.model{background:#ffb84d;height:100%;position:absolute}</style><h1>Becquerel Review tail latency</h1><p class="target">Target: P90 &lt; 10 seconds. Measured P90: ${sec(d.overall.p90)}.</p><section><h2>Latency histogram (2.5s bins)</h2><div class="hist">${histogram.map(b=>`<div class="bar" style="height:${Math.max(2,b.count/Math.max(...histogram.map(x=>x.count))*230)}px"><title>${sec(b.from)}–${sec(b.to)}: ${b.count}</title></div>`).join("")}</div></section>${scatters.map(scatter).join("")}<section><h2>Tail waterfalls</h2>${examples.map((r,i)=>`<div class="wf"><span>${["Fast","Median","Slow","Extreme"][i]}: ${r.fixtureId}</span><div class="track"><i class="model" style="width:${r.modelFraction*100}%"></i></div><b>${sec(r.serverDurationMs)}</b></div>`).join("")}</section>`; }
function fmt(value: unknown) { return String(value); }
function sec(ms: number) { return `${(ms / 1000).toFixed(3)}s`; }

main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
