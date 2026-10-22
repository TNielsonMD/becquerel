import { z } from 'zod';
export const privilegedPaths = {
  modelPricing: { path: '/api/developer/model-pricing', methods: ['POST'] },
  memberAnalytics: { path: '/api/developer/member-analytics', methods: ['GET'] },
  console: { path: '/api/developer/console', methods: ['GET'] },
  catalog: { path: '/api/developer/database/catalog', methods: ['GET'] },
  article: { path: '/api/developer/database/article', methods: ['GET'] },
  topic: { path: '/api/developer/database/topic', methods: ['GET'] },
  database: { path: '/api/developer/database', methods: ['PATCH'] },
  corpus: { path: '/api/developer/second-look', methods: ['GET', 'POST', 'PATCH', 'DELETE'] },
  mapping: { path: '/api/radiopaedia-mappings', methods: ['PATCH'] },
} as const;
export type PrivilegedOperation = keyof typeof privilegedPaths;
export const articleQuery = z.object({ id: z.string().uuid() }).strict();
export const topicQuery = z.object({ key: z.string().regex(/^[a-z][a-z0-9_]{1,119}$/) }).strict();
export const mappingSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('verify'), mappingId: z.string().uuid() }).strict(),
  z.object({ action: z.literal('reject'), mappingId: z.string().uuid() }).strict(),
  z.object({ action: z.literal('edit'), mappingId: z.string().uuid(), url: z.string().trim().min(1).max(500) }).strict(),
]);
