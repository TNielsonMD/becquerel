import { AsyncLocalStorage } from "node:async_hooks";
import { randomBytes } from "node:crypto";
import { performance } from "node:perf_hooks";

export type LatencyMetadata = Record<string, string | number | boolean | null | undefined>;

export type LatencyEvent = {
  stage: string;
  category: "client" | "server" | "model" | "database" | "retrieval" | "parsing" | "render" | "network" | "other";
  startMs: number;
  endMs: number;
  durationMs: number;
  metadata?: LatencyMetadata;
};

export type LatencyTrace = {
  requestId: string;
  kind: "review" | "impression" | "learn" | "combined";
  startedAt: string;
  events: LatencyEvent[];
  diagnostics: { sdkRetries: number; sdkTimeouts: number; sdkRetryReasons: string[] };
  now: () => number;
};

const storage = new AsyncLocalStorage<LatencyTrace>();

export function latencyDiagnosticsEnabled() {
  return process.env.NODE_ENV !== "production" || process.env.BECQUEREL_LATENCY_DIAGNOSTICS === "true" || process.env.RAID_LATENCY_DIAGNOSTICS === "true";
}

export function createLatencyTrace(kind: LatencyTrace["kind"], requestId = createLatencyRequestId()): LatencyTrace {
  const origin = performance.now();
  return { requestId, kind, startedAt: new Date().toISOString(), events: [], diagnostics: { sdkRetries: 0, sdkTimeouts: 0, sdkRetryReasons: [] }, now: () => performance.now() - origin };
}

export function createLatencyRequestId() {
  return `BECQUEREL-LATENCY-${randomBytes(3).toString("hex").toUpperCase()}`;
}

export function currentLatencyTrace() {
  return storage.getStore();
}

export function recordOpenAISdkLog(message: string) {
  const trace = currentLatencyTrace();
  if (!trace) return;
  if (/retrying/i.test(message)) {
    trace.diagnostics.sdkRetries++;
    const reason = /timed out/i.test(message) ? "timeout" : /connection/i.test(message) ? "connection" : /response error/i.test(message) ? "response_error" : "unspecified";
    trace.diagnostics.sdkRetryReasons.push(reason);
  }
  if (/timed out/i.test(message)) trace.diagnostics.sdkTimeouts++;
}

export function withLatencyTrace<T>(trace: LatencyTrace, operation: () => PromiseLike<T>) {
  return storage.run(trace, operation);
}

export async function traceStage<T>(stage: string, category: LatencyEvent["category"], operation: () => PromiseLike<T> | T, metadata?: LatencyMetadata): Promise<T> {
  const trace = currentLatencyTrace();
  if (!trace) return operation();
  const startMs = trace.now();
  try {
    return await operation();
  } finally {
    const endMs = trace.now();
    trace.events.push({ stage, category, startMs, endMs, durationMs: endMs - startMs, ...(metadata ? { metadata } : {}) });
  }
}

export function traceStageSync<T>(stage: string, category: LatencyEvent["category"], operation: () => T, metadata?: LatencyMetadata): T {
  const trace = currentLatencyTrace();
  if (!trace) return operation();
  const startMs = trace.now();
  try {
    return operation();
  } finally {
    const endMs = trace.now();
    trace.events.push({ stage, category, startMs, endMs, durationMs: endMs - startMs, ...(metadata ? { metadata } : {}) });
  }
}

export function addLatencyEvent(stage: string, category: LatencyEvent["category"], startMs: number, metadata?: LatencyMetadata) {
  const trace = currentLatencyTrace();
  if (!trace) return;
  const endMs = trace.now();
  trace.events.push({ stage, category, startMs, endMs, durationMs: endMs - startMs, ...(metadata ? { metadata } : {}) });
}

export function serverTimingHeader(trace: LatencyTrace) {
  return trace.events
    .filter(event => event.durationMs >= 0)
    .map((event, index) => `${safeMetric(event.stage)}_${index + 1};dur=${event.durationMs.toFixed(1)}`)
    .join(", ");
}

function safeMetric(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9_-]+/g, "_").slice(0, 48);
}
