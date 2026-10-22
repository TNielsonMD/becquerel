import { z } from 'zod';

// Shared exact legacy input contract; no actor/role/table selectors.
export const modelPricingSchema = z.object({
  model: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,119}$/),
  effectiveFrom: z.string().datetime(),
  input: z.number().finite().min(0).max(1000000),
  cachedInput: z.number().finite().min(0).max(1000000),
  output: z.number().finite().min(0).max(1000000),
  backfill: z.boolean(),
}).strict();
export type ModelPricingInput = z.infer<typeof modelPricingSchema>;
export const MODEL_PRICING_DEADLINE_MS = 180_000;
// Includes the separate 10s authentication budget and 5s response margin.
export const MODEL_PRICING_BROWSER_MS = 195_000;
