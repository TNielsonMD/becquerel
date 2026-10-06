type Scheduler = { schedule: (callback: () => void) => unknown; cancel: (handle: unknown) => void };
const timers: Scheduler = {
  schedule: callback => setTimeout(callback, 30),
  cancel: handle => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

// Presentation only. The caller stores incoming text immediately and never awaits a tick.
export function createPacedReveal(onReveal: (text: string) => void, scheduler: Scheduler = timers, immediate = false) {
  let received = '', visible = 0, handle: unknown = null, disposed = false;
  let drained: (() => void) | undefined;
  function settle() { if (visible === received.length) { drained?.(); drained = undefined; } }
  function emit() { if (!disposed) onReveal(received.slice(0, visible)); settle(); }
  function tick() {
    handle = null;
    if (disposed) return;
    const pending = received.length - visible;
    // Phrase-sized groups, with progressive catch-up for a burst/long queue.
    const target = Math.min(received.length, visible + Math.max(24, Math.ceil(pending / 12)));
    let end = target;
    if (target < received.length) {
      const boundary = received.slice(target, target + 16).search(/\s/);
      if (boundary >= 0) end += boundary + 1;
      // Never split a UTF-16 surrogate pair when a very long word has no boundary.
      else if (/[\uD800-\uDBFF]/.test(received[end - 1])) end++;
    }
    visible = Math.min(end, received.length); emit();
    if (visible < received.length) handle = scheduler.schedule(tick);
  }
  function flush() {
    if (handle !== null) scheduler.cancel(handle);
    handle = null; visible = received.length; emit();
  }
  return {
    append(text: string) {
      if (disposed) return;
      received += text;
      if (immediate) flush();
      else if (handle === null) handle = scheduler.schedule(tick);
    },
    finish() {
      if (disposed || visible === received.length) return Promise.resolve();
      return new Promise<void>(resolve => { drained = resolve; });
    },
    flush,
    dispose() {
      disposed = true;
      if (handle !== null) scheduler.cancel(handle);
      handle = null; drained?.(); drained = undefined;
    },
  };
}
