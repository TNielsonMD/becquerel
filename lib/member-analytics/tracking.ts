import 'server-only';
import { randomUUID } from 'node:crypto';
import { createAdminClient } from '@/lib/supabase/admin';
import { currentLatencyTrace } from '@/lib/latency/trace';
import { useMockAI } from '@/lib/ai/client';
import { estimateCost, type Pricing } from './cost';

import { context, type Usage } from "./context";
export async function trackRequest(userId: string, feature: 'review' | 'impression' | 'learn', operation: () => Promise<Response>, schedule?: (work: () => Promise<void>) => void): Promise<Response> {
  const started = Date.now();
  const id = randomUUID();
  const state = { usage: [] as Usage[], attempts: 0 };
  return context.run(state, async () => {
    const startRecording = (async () => {
    try {
      const { error } = await createAdminClient().from('member_api_requests').insert({ id, user_id: userId, feature, started_at: new Date(started).toISOString(), finished_at: null, duration_ms: 0, outcome: 'pending', is_mock: useMockAI(), model_calls: 0, sdk_retries: 0 });
      return !error;
    } catch { return false; }
    })();
    let outcome = 'failed';
    let httpStatus: number | null = null;
    try { const result = await operation(); httpStatus = result.status; outcome = result.ok ? 'success' : 'failed'; return result; }
    finally {
      const finished = Date.now();
      const retries = currentLatencyTrace()?.diagnostics.sdkRetries ?? 0;
      const persist = async () => {
      try {
        const startedRecorded = await startRecording;
        const db = createAdminClient();
        const row = { id, user_id: userId, feature, started_at: new Date(started).toISOString(), finished_at: new Date(finished).toISOString(), duration_ms: finished - started, outcome, is_mock: useMockAI(), sdk_retries: retries, model_calls: state.attempts, http_status: httpStatus, failure_category: outcome === 'failed' ? httpStatus === 401 ? 'authentication' : httpStatus === 403 ? 'authorization' : httpStatus === 429 ? 'rate_limit' : 'unknown' : null };
        const { error } = startedRecorded ? await db.from('member_api_requests').update(row).eq('id', id) : await db.from('member_api_requests').insert(row);
        if (error) throw error;
        const rows = [];
        for (const usage of state.usage) {
          const { data, error: pricingError } = await db.from('model_pricing').select('*').eq('model', usage.model).lte('effective_from', new Date(started).toISOString()).order('effective_from', { ascending: false }).limit(1).maybeSingle();
          if (pricingError) throw pricingError;
          const price = data as Pricing | null;
          rows.push({ ...usage, request_id: id, pricing_id: price?.id ?? null, estimated_cost_usd: estimateCost(usage, price) });
        }
        if (rows.length) { const { error: usageError } = await db.from('member_model_usage').insert(rows); if (usageError) throw usageError; }
      } catch { console.error('Member analytics persistence failed; usage may be incomplete.'); }
      };
      if (schedule) {
        try { schedule(persist); } catch { console.error('Member analytics scheduling failed; usage may be incomplete.'); }
      } else await persist();
    }
  });
}
