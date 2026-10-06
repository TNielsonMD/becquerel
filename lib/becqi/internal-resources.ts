import 'server-only';
import { searchBecquerelResources } from '@/lib/resources/search';
import type { BecquerelResource, ResourceType } from '@/lib/resources/types';
import type { BecqiRequest } from './context';

export type InternalResourceLookup = { requested: boolean; resources: BecquerelResource[]; available: boolean };
export function resourceIntent(question: string): { requested: boolean; types?: ResourceType[] } {
  const text = question.toLowerCase();
  const clinicalSource = /\bsource of (?:the )?(?:bleeding|hemorrhage|pain|infection|artifact)\b/.test(text);
  const requested = /\b(readings?|articles?|papers?|references?|radiographics|radiopaedia|library|save|learn more|learn topics?)\b|\b(anything|something)\b.*\b(becquerel|review later)\b|\bbecquerel\b.*\b(anything|something)\b/.test(text) || (!clinicalSource && /\bsources?\b/.test(text));
  const types: ResourceType[] | undefined = /radiographics/.test(text) ? ['radiographics_article'] : /radiopaedia/.test(text) ? ['radiopaedia'] : /\b(topics?|learn)\b/.test(text) ? ['learn_topic'] : /\b(papers?|articles?)\b/.test(text) ? ['radiographics_article', 'paper'] : undefined;
  return { requested, ...(types ? { types } : {}) };
}
export async function lookupBecqiResources(input: BecqiRequest): Promise<InternalResourceLookup> {
  const intent = resourceIntent(input.message);
  if (!intent.requested) return { requested: false, resources: [], available: true };
  const context = input.caseContext;
  const concepts = [...(context?.review?.topics?.map(t => t.topicKey) ?? []), ...(context?.review?.secondLook?.flatMap(s => [s.findingKey, s.associationKey]) ?? [])];
  // These strings are inspected locally against a public canonical vocabulary. Only matched
  // catalog concept IDs/keys reach Supabase; no raw report/question or embeddings are sent.
  const caseText = [context?.report?.currentFindings, context?.report?.currentImpression, ...context?.review?.secondLook?.map(s => s.title) ?? []].filter(Boolean).join(' ');
  const priorQuestion = !context && /\b(this|that|it|those|them)\b/i.test(input.message) ? [...input.history].reverse().find(m => m.role === 'user')?.content ?? '' : '';
  try {
    const resources = await searchBecquerelResources({ query: `${input.message} ${priorQuestion}`, concepts, caseText, modality: context?.study?.modality, studyType: context?.study?.studyType, bodyRegions: context?.study?.bodyRegions, contextTags: context?.study?.contextTags, types: intent.types, limit: 5 });
    return { requested: true, resources, available: true };
  } catch { return { requested: true, resources: [], available: false }; }
}
export function internalResourceReply(lookup: InternalResourceLookup) {
  if (!lookup.available) return 'The internal Becquerel resource lookup could not complete. Please try again.';
  if (!lookup.resources.length) return "I don’t currently have a strong matching resource in the Becquerel library for this question. Try a more specific radiology topic or concept.";
  const count = lookup.resources.length;
  const concepts = [...new Set(lookup.resources.flatMap(r => r.matchedConcepts))].slice(0, 5);
  return `I found ${count} matching resource${count === 1 ? '' : 's'} in Becquerel${concepts.length ? ` relevant to ${concepts.join(', ')}` : ''}.\n\nOpen the verified resources below${lookup.resources.some(r => r.saveable) ? ', or use Save to Library to keep a supported item for later' : ''}. Saving a resource keeps the resource, not this conversation.`;
}
