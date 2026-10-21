import "server-only";

/** Generic reason: never retain or expose a caller-supplied signal.reason. */
export function checkAuthenticationCancellation(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException("Authentication cancelled.", "AbortError");
}

/** Also supplies the query's signal to PostgREST's abort-aware retry waits. */
export function authenticationQuery<T extends { abortSignal(signal: AbortSignal): unknown }>(query: T, signal?: AbortSignal): T {
  checkAuthenticationCancellation(signal);
  if (signal) query.abortSignal(signal);
  return query;
}

/** Per-client transport, never a global fetch override or shared session. */
export function authenticationFetch(signal: AbortSignal): typeof fetch {
  return async (input, init) => {
    checkAuthenticationCancellation(signal);
    const existing = init?.signal ?? (input instanceof Request ? input.signal : undefined);
    const combined = existing && existing !== signal ? AbortSignal.any([signal, existing]) : signal;
    try {
      const result = await globalThis.fetch(input, { ...init, signal: combined });
      checkAuthenticationCancellation(signal);
      return result;
    } catch (error) {
      checkAuthenticationCancellation(signal);
      throw error;
    }
  };
}
