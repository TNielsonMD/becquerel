import { normalizeTechnicalNames } from "@/lib/ui/editorial";
import { z } from "zod";
import { CanonicalTopicSchema } from "@/lib/ai/schemas/learn";
import { useMockAI } from "@/lib/ai/client";
import { runLearnModel } from "@/lib/ai/learn";
import { buildMockCanonicalTopics } from "@/lib/mock/learn";
import { getCanonicalTopics, saveCanonicalTopics } from "./topicRepository";
import { normalizeTopicKey } from "./topicKeys";
import { mergeTopic } from "./merge";
import type { CanonicalLearnTopic, LearnResponse, LearnTopicDescriptor } from "@/lib/types";
import { traceStage, traceStageSync } from "@/lib/latency/trace";

export const LearnRequestSchema = z.object({
  topicKeys: z.array(z.string().min(1).max(120)).min(1).max(4),
}).strict();

function descriptorFor(input: string): LearnTopicDescriptor {
  const topicKey = normalizeTopicKey(input);
  if (!/^[a-z]+(?:_[a-z]+)*$/.test(topicKey)) throw new Error("Invalid canonical topic key.");
  // Titles come from canonical keys, never client-supplied case prose.
  return { topicKey, title: normalizeTechnicalNames(topicKey.replaceAll("_", " ").replace(/\b\w/g, c => c.toUpperCase())) };
}

type Dependencies = {
  lookup: typeof getCanonicalTopics;
  save: typeof saveCanonicalTopics;
  generate: (descriptor: LearnTopicDescriptor, signal?: AbortSignal) => Promise<CanonicalLearnTopic>;
};

/** Standalone callers own HTTP waiting; the creator owns actual work/accounting. */
export type LearnResolutionLifecycle = {
  sharedDeadlineMs: number;
  observeOwnedWork: (work: Promise<unknown>) => void;
};
export class LearnGenerationTimeoutError extends Error {
  constructor() { super("Learning generation unavailable."); this.name = "LearnGenerationTimeoutError"; }
}

/** Race waiting only. The observed work remains alive until its actual settlement. */
function waitForWork<T>(work: Promise<T>, signal?: AbortSignal, release?: () => void): Promise<T> {
  if (!signal) return work;
  signal.throwIfAborted();
  return new Promise<T>((resolve, reject) => {
    // Settled observers retain only this cleared slot, not abandoned request closures.
    const slot: { finish?: (error?: unknown, value?: T) => void } = {};
    const abort = () => slot.finish?.(signal.reason);
    slot.finish = (error, value) => {
      signal.removeEventListener("abort", abort);
      slot.finish = undefined;
      release?.();
      if (error !== undefined) reject(error); else resolve(value as T);
    };
    signal.addEventListener("abort", abort, { once: true });
    void work.then(value => slot.finish?.(undefined, value), error => slot.finish?.(error));
    if (signal.aborted) abort();
  });
}

type PendingGeneration = {
  work: Promise<CanonicalLearnTopic>;
  result: Promise<CanonicalLearnTopic>;
  control: { waiters: number; modelStarted: boolean; settled: boolean; controller?: AbortController };
};

/** Cache-first resolver; concurrent requests for the same missing topic share one generation. */
export function createLearnResolver(deps: Dependencies) {
  const pending = new Map<string, PendingGeneration>();
  return async function resolveLearn(topicKeys: string[], signal?: AbortSignal, lifecycle?: LearnResolutionLifecycle): Promise<LearnResponse> {
    signal?.throwIfAborted();
    if (lifecycle && (!Number.isSafeInteger(lifecycle.sharedDeadlineMs) || lifecycle.sharedDeadlineMs < 1 || lifecycle.sharedDeadlineMs > 180_000)) throw new Error("Invalid Learn generation deadline.");
    const descriptors = traceStageSync("learn.descriptor_processing", "server", () => [...new Map(topicKeys.map(key => { const d = descriptorFor(key); return [d.topicKey, d] as const; })).values()]);
    const lookup = await traceStage("learn.initial_cache_lookup", "database", () => deps.lookup(descriptors.map(d => d.topicKey), signal), { itemCount: descriptors.length });
    signal?.throwIfAborted();
    let misses = 0;
    const topics = [];
    for (const [index, descriptor] of descriptors.entries()) {
      signal?.throwIfAborted();
      let canonical = lookup.found.get(descriptor.topicKey);
      if (!canonical) {
        misses++;
        let entry = pending.get(descriptor.topicKey);
        if (!entry) {
          const controller = lifecycle ? new AbortController() : undefined;
          const sharedSignal = controller?.signal;
          const control = { waiters: 0, modelStarted: false, settled: false, controller };
          const timer = lifecycle ? setTimeout(() => controller!.abort(new LearnGenerationTimeoutError()), lifecycle.sharedDeadlineMs) : undefined;
          const work = (async () => {
            sharedSignal?.throwIfAborted();
            // Recheck because another request may have filled the cache since lookup.
            const current = await traceStage("learn.cache_recheck", "database", () => deps.lookup([descriptor.topicKey], sharedSignal), { itemCount: 1 });
            sharedSignal?.throwIfAborted();
            const cached = current.found.get(descriptor.topicKey);
            if (cached) return cached;
            control.modelStarted = true;
            const generatedRaw = await deps.generate(descriptor, sharedSignal);
            // Usage is captured inside the model adapter before this checkpoint.
            sharedSignal?.throwIfAborted();
            const generated = traceStageSync("learn.generated_topic_validation", "parsing", () => CanonicalTopicSchema.strict().parse(generatedRaw));
            if (normalizeTopicKey(generated.topicKey) !== descriptor.topicKey) throw new Error("Learn model changed the requested topic key.");
            const clean = { ...generated, topicKey: descriptor.topicKey };
            await traceStage("learn.canonical_topic_save", "database", () => deps.save([clean], sharedSignal), { itemCount: 1 });
            sharedSignal?.throwIfAborted();
            return clean;
          })();
          const result = waitForWork(work, sharedSignal);
          entry = { work, result, control };
          pending.set(descriptor.topicKey, entry);
          const created = entry;
          const cleanup = () => {
            control.settled = true;
            if (timer !== undefined) clearTimeout(timer);
            if (pending.get(descriptor.topicKey) === created) pending.delete(descriptor.topicKey);
          };
          void work.then(cleanup, cleanup);
          // All waiters may leave; this observer does not suppress their errors.
          void result.catch(() => {});
          lifecycle?.observeOwnedWork(work);
        }
        const current = entry;
        current.control.waiters++;
        let released = false;
        const release = () => {
          if (released) return;
          released = true;
          current.control.waiters--;
          if (!current.control.waiters && !current.control.modelStarted && !current.control.settled) current.control.controller?.abort(new DOMException("Learning work cancelled.", "AbortError"));
        };
        try { canonical = await waitForWork(current.result, signal, release); }
        finally { release(); }
      }
      signal?.throwIfAborted();
      topics.push(traceStageSync("learn.topic_merge", "server", () => mergeTopic(descriptor, CanonicalTopicSchema.strict().parse(canonical), index)));
    }
    return { topics, cache: { hits: descriptors.length - misses, misses } };
  };
}

export const resolveLearnTopics = createLearnResolver({
  lookup: getCanonicalTopics,
  save: saveCanonicalTopics,
  async generate(descriptor, signal) {
    signal?.throwIfAborted();
    if (useMockAI()) return buildMockCanonicalTopics([descriptor])[0];
    const output = await runLearnModel([descriptor], signal);
    if (output.topics.length !== 1) throw new Error("Expected one canonical topic.");
    return output.topics[0];
  },
});
