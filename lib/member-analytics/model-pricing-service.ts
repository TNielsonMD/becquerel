import 'server-only';
import type { createAdminClient } from '../supabase/admin';
import { estimateCost, type Pricing } from './cost';
import type { ModelPricingInput } from './model-pricing-contract';

export class ModelPricingError extends Error {
  constructor(readonly code: 'pricing_duplicate' | 'pricing_uncertain', readonly insertionRejected = false) {
    super(code === 'pricing_duplicate' ? 'Price could not be saved. This model and effective date may already exist.' : 'Pricing may have partially completed. Check saved pricing history and refresh analytics before another explicit action.');
    this.name = 'ModelPricingError';
  }
}

/** Internal service-role operation. The HTTP adapter must establish developer access.
 * Separate calls commit independently. Cancellation never implies rollback.
 */
export async function saveModelPricing(db: ReturnType<typeof createAdminClient>, input: ModelPricingInput, signal?: AbortSignal) {
  const check = () => signal?.throwIfAborted();
  check();
  try {
    const { data: price, error } = await db.from('model_pricing').insert({ model: input.model, effective_from: input.effectiveFrom, input_usd_per_million: input.input, cached_input_usd_per_million: input.cachedInput, output_usd_per_million: input.output }).select('*').single();
    check();
    if (error || !price) throw new ModelPricingError(error?.code === '23505' ? 'pricing_duplicate' : 'pricing_uncertain', true);
    let updated = 0;
    if (input.backfill) {
      check();
      const { data: later, error: laterError } = await db.from('model_pricing').select('effective_from').eq('model', input.model).gt('effective_from', input.effectiveFrom).order('effective_from').limit(1).maybeSingle();
      check(); if (laterError) throw laterError;
      // Collect ALL pages before mutation: updates remove rows from this filter.
      const missing: Record<string, unknown>[] = [];
      for (let offset = 0; ; offset += 500) {
        check();
        // Conservative resource refusal, never return truncated backfill success.
        if (signal && offset >= 100_000) throw new ModelPricingError('pricing_uncertain');
        const { data, error: readError } = await db.from('member_model_usage').select('id,input_tokens,cached_input_tokens,output_tokens,member_api_requests!inner(started_at)').eq('model', input.model).is('estimated_cost_usd', null).order('id').range(offset, offset + 499);
        check(); if (readError || !data) throw readError ?? new Error();
        missing.push(...data as unknown as Record<string, unknown>[]);
        if (data.length < 500) break;
      }
      for (const row of missing) {
        check();
        const parent = row.member_api_requests as { started_at: string };
        if (Date.parse(parent.started_at) < Date.parse(input.effectiveFrom) || later && Date.parse(parent.started_at) >= Date.parse(later.effective_from)) continue;
        const cost = estimateCost({ input_tokens: row.input_tokens as number | null, cached_input_tokens: row.cached_input_tokens as number | null, output_tokens: row.output_tokens as number | null }, price as Pricing);
        if (cost == null) continue;
        const { error: updateError } = await db.from('member_model_usage').update({ pricing_id: price.id, estimated_cost_usd: cost }).eq('id', row.id).is('estimated_cost_usd', null);
        check(); if (updateError) throw updateError;
        // Preserve legacy count: acknowledged conditional statements, not rowcount.
        updated++;
      }
    }
    return { ok: true as const, updated };
  } catch (error) {
    check();
    if (error instanceof ModelPricingError) throw error;
    throw new ModelPricingError('pricing_uncertain');
  }
}
