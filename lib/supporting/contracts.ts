import { z } from 'zod';
/** Frozen legacy ingestion vocabulary; no new behavioral analytics categories. */
export const interactionActions = ['learn_open', 'edits_view', 'impression_view', 'impression_copy', 'mode_full', 'mode_impression', 'second_look_rating_edit', 'edit_apply', 'impression_apply'] as const;
export const feedbackSchema = z.object({ exposureId: z.string().uuid(), clientEventId: z.string().uuid(), feedback: z.enum(['useful', 'not_useful']) }).strict();
export const interactionSchema = z.object({ id: z.string().uuid(), action: z.enum(interactionActions), exposureId: z.string().uuid().optional(), topicKey: z.string().regex(/^[a-z][a-z0-9_]{1,119}$/).optional() }).strict();
export const searchSchema = z.object({ query: z.string().trim().min(2).max(180) }).strict();
export type FeedbackInput = z.infer<typeof feedbackSchema>;
export type InteractionInput = z.infer<typeof interactionSchema>;
export type InteractionAction = InteractionInput['action'];
export const supportingPaths = { feedback: '/api/feedback', interaction: '/api/analytics/events', search: '/api/radiographics/search' } as const;
export type SupportingOperation = keyof typeof supportingPaths;
