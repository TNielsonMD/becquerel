import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
export type Usage = { id: string; model: string; provider_response_id: string | null; input_tokens: number | null; cached_input_tokens: number | null; output_tokens: number | null; reasoning_tokens: number | null };
export const context = new AsyncLocalStorage<{ usage: Usage[]; attempts: number }>();
// Called immediately after a provider response, before clinical output validation.
export function recordModelUsage(response: { id?: string; model: string; usage?: { input_tokens: number; output_tokens: number; input_tokens_details?: { cached_tokens?: number }; output_tokens_details?: { reasoning_tokens?: number } } | null }) {
  context.getStore()?.usage.push({ id: randomUUID(), model: response.model, provider_response_id: response.id ?? null, input_tokens: response.usage?.input_tokens ?? null, cached_input_tokens: response.usage?.input_tokens_details?.cached_tokens ?? null, output_tokens: response.usage?.output_tokens ?? null, reasoning_tokens: response.usage?.output_tokens_details?.reasoning_tokens ?? null });
}

export function recordModelAttempt() { const state = context.getStore(); if (state) state.attempts++; }
