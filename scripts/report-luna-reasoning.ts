import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

type Run = {
  id: string;
  run: number;
  model: string;
  reasoningEffort: "low" | "medium" | "high";
  executionStatus: "completed" | "error";
  schemaValid: boolean;
  latencyMs: number;
  inputTokens: number | null;
  cachedInputTokens: number | null;
  outputTokens: number | null;
  reasoningTokens: number | null;
  estimatedApiCost: { usd: number | null; normalizedUncachedUsd?: number | null };
  secondLook: { feedbackKey: string; title: string }[];
  edits: { section: string; category: string }[];
  impression: string[];
  learnTopics: unknown[];
};

async function main() {
const root = process.cwd();
const basename = "luna-reasoning-benchmark";
const data = JSON.parse(await readFile(path.join(root, "tests/results", `${basename}.json`), "utf8")) as { generatedAt: string; results: Run[] };
const efforts = ["low", "medium", "high"] as const;
const cases = [
  ["hypotension-negative-pe", "001"],
  ["chronic-pe-dyspnea-ground-glass", "002"],
  ["trauma-rib-fractures-abdominal-wall-contusion", "003"],
] as const;

const completed = (runs: Run[]) => runs.filter(run => run.executionStatus === "completed");
const nums = (runs: Run[], pick: (run: Run) => number | null | undefined) => completed(runs).flatMap(run => {
  const value = pick(run);
  return value === null || value === undefined ? [] : [value];
});
const mean = (values: number[]) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
const median = (values: number[]) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const p90 = (values: number[]) => values.length ? [...values].sort((a, b) => a - b)[Math.ceil(values.length * .9) - 1] : null;
const sd = (values: number[]) => {
  if (values.length < 2) return null;
  const average = mean(values)!;
  return Math.sqrt(values.reduce((sum, value) => sum + (value - average) ** 2, 0) / (values.length - 1));
};
const fixed = (value: number | null, digits = 2) => value === null ? "N/A" : value.toFixed(digits);
const integer = (value: number | null) => value === null ? "N/A" : Math.round(value).toString();
const money = (value: number | null) => value === null ? "N/A" : `$${value.toFixed(6)}`;
const safe = (value: string) => value.replaceAll("|", "&#124;").replaceAll("\n", " ");

function frequencies(values: string[]) {
  return [...values.reduce((map, value) => map.set(value, (map.get(value) ?? 0) + 1), new Map<string, number>())]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function themeLines(runs: Run[]) {
  const successful = completed(runs);
  if (!successful.length) return ["- No successful output was generated."];
  const perRun = (pick: (run: Run) => string[]) => successful.flatMap(run => [...new Set(pick(run))]);
  const sl = frequencies(perRun(run => run.secondLook.map(item => item.feedbackKey)));
  const edits = frequencies(perRun(run => run.edits.map(item => `${item.section.trim().toLowerCase()} — ${item.category}`)));
  const impressions = frequencies(perRun(run => run.impression.map(item => item.replace(/^\s*\d+[.)]\s*/, ""))));
  const format = (label: string, items: [string, number][]) => {
    if (!items.length) return `- ${label}: not generated in any run.`;
    const recurring = items.filter(([, count]) => count > 1);
    const oneOff = items.length - recurring.length;
    const recurringText = recurring.map(([item, count]) => `${safe(item)} (${count}/${successful.length} runs)`).join("; ");
    if (!recurring.length) return `- ${label}: varied across runs; ${oneOff} distinct themes appeared in 1/${successful.length} run each.`;
    return `- ${label}: ${recurringText}${oneOff ? `; ${oneOff} additional one-run variants` : ""}`;
  };
  return [format("Second Look themes", sl), format("Edit section/category themes", edits), format("Impression statements", impressions)];
}

const overallRows = efforts.map(effort => {
  const runs = data.results.filter(run => run.reasoningEffort === effort);
  const latency = nums(runs, run => run.latencyMs);
  const cost = nums(runs, run => run.estimatedApiCost.usd);
  return `| ${effort.toUpperCase()} | ${completed(runs).length}/${runs.length} | ${integer(mean(latency))} | ${integer(median(latency))} | ${fixed(mean(nums(runs, run => run.inputTokens)), 1)} | ${fixed(mean(nums(runs, run => run.cachedInputTokens)), 1)} | ${fixed(mean(nums(runs, run => run.outputTokens)), 1)} | ${fixed(mean(nums(runs, run => run.reasoningTokens)), 1)} | ${money(mean(cost))} | ${money(median(cost))} | ${money(cost.length ? Math.min(...cost) : null)} | ${money(cost.length ? Math.max(...cost) : null)} |`;
});

const caseRows = cases.flatMap(([id, number]) => efforts.map(effort => {
  const runs = data.results.filter(run => run.id === id && run.reasoningEffort === effort);
  const cost = nums(runs, run => run.estimatedApiCost.usd);
  return `| ${number} ${effort[0].toUpperCase() + effort.slice(1)} | ${runs.length} | ${integer(median(nums(runs, run => run.latencyMs)))} | ${money(mean(cost))} | ${fixed(mean(nums(runs, run => run.outputTokens)), 1)} | ${fixed(mean(nums(runs, run => run.reasoningTokens)), 1)} | ${money(sd(cost))} | ${runs.filter(run => run.executionStatus === "error").length} |`;
}));

const costRows = efforts.map(effort => {
  const runs = data.results.filter(run => run.reasoningEffort === effort);
  const cost = mean(nums(runs, run => run.estimatedApiCost.usd));
  return `| ${effort[0].toUpperCase() + effort.slice(1)} | ${money(cost)} | ${money(cost === null ? null : cost * 1000)} |`;
});

const latencyRows = efforts.map(effort => {
  const latency = nums(data.results.filter(run => run.reasoningEffort === effort), run => run.latencyMs);
  return `| ${effort[0].toUpperCase() + effort.slice(1)} | ${integer(median(latency))} | ${integer(mean(latency))} | ${integer(p90(latency))} | ${latency.length ? Math.min(...latency) : "N/A"} | ${latency.length ? Math.max(...latency) : "N/A"} |`;
});

const consistencyRows = cases.flatMap(([id, number]) => efforts.map(effort => {
  const runs = data.results.filter(run => run.id === id && run.reasoningEffort === effort);
  return `| ${number} ${effort[0].toUpperCase() + effort.slice(1)} | ${fixed(mean(completed(runs).map(run => run.secondLook.length)), 2)} | ${fixed(mean(completed(runs).map(run => run.edits.length)), 2)} | ${fixed(mean(completed(runs).map(run => run.impression.length)), 2)} | ${runs.filter(run => run.schemaValid).length}/${runs.length} | ${completed(runs).length}/${runs.length} |`;
}));

const normalizedRows = efforts.map(effort => {
  const runs = data.results.filter(run => run.reasoningEffort === effort);
  return `| ${effort[0].toUpperCase() + effort.slice(1)} | ${money(mean(nums(runs, run => run.estimatedApiCost.usd)))} | ${money(mean(nums(runs, run => run.estimatedApiCost.normalizedUncachedUsd)))} |`;
});

const manual = cases.flatMap(([id, number]) => [
  `### Golden Case ${number}`,
  "",
  ...efforts.flatMap(effort => [
    `**${effort.toUpperCase()}**`,
    "",
    ...themeLines(data.results.filter(run => run.id === id && run.reasoningEffort === effort)),
    "",
  ]),
]);

const markdown = [
  "# GPT-5.6 Luna reasoning-effort benchmark",
  "",
  `Generated: ${data.generatedAt}`,
  "",
  "- Total API calls: 45",
  "- Model: `gpt-5.6-luna`",
  "- Reasoning levels: low / medium / high",
  "- Cases: 001 / 002 / 003",
  "- Repetitions: 5 per case × reasoning combination",
  "",
  "## Table 1 — Overall reasoning-effort comparison",
  "",
  "| Effort | Runs completed/attempted | Mean latency (ms) | Median latency (ms) | Mean input tokens | Mean cached input tokens | Mean output tokens | Mean reasoning tokens | Mean estimated cost/report | Median estimated cost/report | Min cost | Max cost |",
  "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
  ...overallRows,
  "",
  "## Table 2 — Case × reasoning comparison",
  "",
  "| Case / effort | N | Median latency (ms) | Mean cost | Mean output tokens | Mean reasoning tokens | Cost SD | Execution failures |",
  "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
  ...caseRows,
  "",
  "## Table 3 — Cost per 1,000 reports",
  "",
  "| Effort | Observed mean cost/report | Observed mean × 1,000 |",
  "| --- | ---: | ---: |",
  ...costRows,
  "",
  "## Table 4 — Latency distribution",
  "",
  "| Effort | Median (ms) | Mean (ms) | Observed p90 (ms) | Minimum (ms) | Maximum (ms) |",
  "| --- | ---: | ---: | ---: | ---: | ---: |",
  ...latencyRows,
  "",
  "Observed p90 is a benchmark statistic from 15 runs per reasoning level.",
  "",
  "## Descriptive output consistency",
  "",
  "Counts describe output shape only and do not assess clinical correctness.",
  "",
  "| Case / effort | Avg Second Looks | Avg Edits | Avg Impression items | Schema-valid | Execution success |",
  "| --- | ---: | ---: | ---: | ---: | ---: |",
  ...consistencyRows,
  "",
  "## Cache-aware cost context",
  "",
  "Observed estimates use each run's reported cached-token count. Normalized uncached estimates price every input token at the uncached rate and are informational only.",
  "",
  "| Effort | Observed mean cost | Normalized uncached mean cost |",
  "| --- | ---: | ---: |",
  ...normalizedRows,
  "",
  "## Manual-review output comparison",
  "",
  "Frequencies describe generated outputs without assigning clinical quality or correctness.",
  "",
  ...manual,
  "Manual clinical review required.",
  "",
].join("\n");

await writeFile(path.join(root, "tests/results", `${basename}.md`), markdown);
console.log(`Wrote tests/results/${basename}.md`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Benchmark report generation failed.");
  process.exitCode = 1;
});
