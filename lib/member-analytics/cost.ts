export type Tokens = { input_tokens: number | null; cached_input_tokens: number | null; output_tokens: number | null };
export type Pricing = { id: string; input_usd_per_million: number; cached_input_usd_per_million: number; output_usd_per_million: number };
export function estimateCost(tokens: Tokens, price: Pricing | null): number | null {
  if (!price || tokens.input_tokens == null || tokens.cached_input_tokens == null || tokens.output_tokens == null) return null;
  if (tokens.cached_input_tokens > tokens.input_tokens) return null;
  return ((tokens.input_tokens - tokens.cached_input_tokens) * Number(price.input_usd_per_million) + tokens.cached_input_tokens * Number(price.cached_input_usd_per_million) + tokens.output_tokens * Number(price.output_usd_per_million)) / 1_000_000;
}
