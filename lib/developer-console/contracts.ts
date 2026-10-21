import { z } from 'zod';
export const memberAnalyticsQuery = z.object({ memberId: z.string().uuid().optional() }).strict();
// Preserve filtersFrom normalization/defaults. Bound strings and reject ambiguous/extra fields.
export const consoleQuery = z.object({
 kind: z.enum(['analytics', 'costs', 'system']),
 scope: z.string().max(120).optional(), range: z.string().max(120).optional(),
 grain: z.string().max(120).optional(), page: z.string().max(120).optional(),
 sort: z.string().max(120).optional(), workflow: z.string().max(120).optional(),
}).strict();
