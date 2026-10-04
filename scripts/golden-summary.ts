export function summarizeMeasurements(runs: { executionStatus: string; latencyMs: number; estimatedApiCost: { usd: number | null } }[]) {
  const completed = runs.filter(r => r.executionStatus === "completed");
  const latencies = completed.map(r => r.latencyMs).sort((a, b) => a - b);
  const costs = completed.flatMap(r => r.estimatedApiCost.usd === null ? [] : [r.estimatedApiCost.usd]);
  const n = latencies.length;
  return {
    attempted: runs.length, completed: n, executionErrors: runs.length - n,
    medianLatencyMs: n ? (latencies[Math.floor((n - 1) / 2)] + latencies[Math.floor(n / 2)]) / 2 : null,
    minLatencyMs: n ? latencies[0] : null,
    maxLatencyMs: n ? latencies[n - 1] : null,
    // Nearest-rank p90: with five completed runs this equals the maximum.
    p90LatencyMs: n ? latencies[Math.ceil(.9 * n) - 1] : null,
    meanCostUsd: costs.length ? costs.reduce((sum, cost) => sum + cost, 0) / costs.length : null,
    costSampleCount: costs.length,
  };
}
