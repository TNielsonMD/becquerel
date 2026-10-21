import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
export class BecqiRateLimitError extends Error {
  constructor(public retryAfter: number, public concurrent = false) { super(concurrent ? 'Becqi is already responding. Stop that response or wait for it to finish.' : 'Becqi is busy. Please wait before asking another question.'); }
}
export function becqiRateLimits() {
  const value = (name: string, fallback: number) => {
    const n = Number(process.env[name] ?? fallback);
    if (!Number.isInteger(n) || n < 1 || n > 100_000) throw new Error('Invalid Becqi rate limit.');
    return n;
  };
  return { minute: value('BECQI_RATE_LIMIT_PER_MINUTE', 10), hour: value('BECQI_RATE_LIMIT_PER_HOUR', 100), day: value('BECQI_RATE_LIMIT_PER_DAY', 500) };
}
export async function acquireBecqiGeneration(userId: string, requestId: string) {
  const limits = becqiRateLimits();
  const { data, error } = await createAdminClient().rpc('acquire_becqi_generation', { p_user_id: userId, p_request_id: requestId, p_minute: limits.minute, p_hour: limits.hour, p_day: limits.day });
  if (error || !data) {
    // The acquire may have committed even when its acknowledgement was lost.
    // Best-effort cleanup targets only this operation; a later commit can still
    // require the existing five-minute database lease expiry. Never retry acquire.
    try { await createAdminClient().rpc('release_becqi_generation', {p_user_id:userId,p_request_id:requestId}); } catch { /* Unknown outcome; existing lease expiry remains the recovery bound. */ }
    throw new Error('Becqi rate limiter unavailable.');
  }
  const result = data as { allowed: boolean; retry_after: number; concurrent: boolean };
  if (!result.allowed) throw new BecqiRateLimitError(result.retry_after, result.concurrent);
  let cleanup: Promise<void> | undefined;
  return () => cleanup ??= (async () => {
    const { error } = await createAdminClient().rpc('release_becqi_generation', { p_user_id: userId, p_request_id: requestId });
    if (error) console.error('Becqi rate-limit release failed.');
  })();
}
