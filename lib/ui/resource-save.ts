import type { BecquerelResource } from '@/lib/resources/types';
export function resourceSaveTarget(resource: BecquerelResource) {
  if (!resource.saveable || resource.type === 'radiopaedia') return null;
  if (resource.type === 'learn_topic') return { key: resource.id, collection: 'topics' as const, body: { topicKey: resource.id, source: 'becqi' } };
  const sourceType = resource.type === 'radiographics_article' ? 'radiographics' : 'paper';
  return { key: `${sourceType}:${resource.id}`, collection: 'articles' as const, body: { sourceType, sourceId: resource.id } };
}
