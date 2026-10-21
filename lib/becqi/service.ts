import 'server-only';
import type { ResponseCreateParamsNonStreaming, ResponseStreamEvent } from 'openai/resources/responses/responses';
import { getOpenAIClient, useMockAI } from '@/lib/ai/client';
import { recordModelAttempt, recordModelUsage } from '@/lib/member-analytics/context';
import { becqiConfiguration } from './config';
import { buildConversationInput, type BecqiRequest } from './context';
import { resourceSearchConfiguration } from './search';

export function becqiModelParameters(input: BecqiRequest): ResponseCreateParamsNonStreaming {
  const config = becqiConfiguration();
  resourceSearchConfiguration();
  return { model: config.model, reasoning: { effort: config.reasoningEffort }, store: false, input: buildConversationInput(input), max_output_tokens: 8_000 };
}
export async function* streamBecqi(input: BecqiRequest, signal: AbortSignal, forceReal = false, provider?: (params: ReturnType<typeof becqiModelParameters>, signal: AbortSignal) => Promise<AsyncIterable<ResponseStreamEvent>>) {
  const params = becqiModelParameters(input);
  if (!provider && !forceReal && useMockAI()) {
    const reply = `Demo response — no AI model was called. ${input.caseContext ? 'Current case context is available for this question.' : 'Ask a general radiology question or paste a report to discuss a case.'}`;
    for (const word of reply.split(/(?<=\s)/)) { signal.throwIfAborted(); yield word; await new Promise(resolve => setTimeout(resolve, 12)); }
    return;
  }
  recordModelAttempt();
  // Override SDK logs for Becqi: caught provider errors can contain clinical inputs.
  const events = provider ? await provider(params, signal) : await getOpenAIClient().withOptions({ logLevel: 'off', maxRetries: 0, timeout: 240_000 }).responses.create({ ...params, stream: true }, { signal });
  let completed = false;
  for await (const event of events) {
    if (event.type === 'response.completed' || event.type === 'response.incomplete' || event.type === 'response.failed') recordModelUsage(event.response);
    signal.throwIfAborted();
    if (event.type === 'response.output_text.delta' || event.type === 'response.refusal.delta') yield event.delta;
    if (event.type === 'response.completed' || event.type === 'response.incomplete' || event.type === 'response.failed') {
      if (event.type !== 'response.completed') throw new Error('Becqi model did not complete.');
      completed = true;
    }
    if (event.type === 'error') throw new Error('Becqi provider stream failed.');
  }
  if (!completed) throw new Error('Becqi stream interrupted.');
}
