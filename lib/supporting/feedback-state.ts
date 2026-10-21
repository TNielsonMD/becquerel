import type { FeedbackInput } from './contracts';
type Rating = FeedbackInput['feedback'];
/** Transient, per-case sender. No response mutates clinical UI state. */
export function createFeedbackSender(send: (input: FeedbackInput, signal: AbortSignal) => Promise<unknown>, uuid: () => string = () => crypto.randomUUID()) {
  const controller = new AbortController();
  const latest = new Map<string, { input: FeedbackInput; pending?: Promise<boolean>; succeeded: boolean }>();
  const tails = new Map<string, Promise<boolean>>();
  function vote(exposureId: string, feedback: Rating): Promise<boolean> {
    if (controller.signal.aborted) return Promise.resolve(false);
    let entry = latest.get(exposureId);
    if (entry?.input.feedback === feedback) {
      if (entry.pending) return entry.pending;
      if (entry.succeeded) return Promise.resolve(true);
    } else {
      try { entry = { input: { exposureId, clientEventId: uuid(), feedback }, succeeded: false }; }
      catch { return Promise.resolve(false); }
      latest.set(exposureId, entry);
    }
    const current = entry;
    // Serialize a user's explicit rating changes for one exposure. Distinct users
    // and exposures remain independent. Failed-attempt retries reuse their UUID.
    const operation = (tails.get(exposureId) ?? Promise.resolve(true)).then(async () => {
      controller.signal.throwIfAborted(); await send(current.input, controller.signal); return true;
    });
    const observed = operation.then(() => { current.succeeded = true; return true; }, () => false);
    current.pending = observed; tails.set(exposureId, observed);
    void observed.then(() => { if (current.pending === observed) current.pending = undefined; if (tails.get(exposureId) === observed) tails.delete(exposureId); });
    return observed;
  }
  return { vote, dispose() { controller.abort(); latest.clear(); tails.clear(); } };
}
