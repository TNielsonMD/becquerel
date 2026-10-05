import { z } from 'zod';
import type { BecqiMessage } from './types';
const MessageSchema = z.object({ id: z.string().uuid(), role: z.enum(['user', 'assistant']), content: z.string().max(48_000), createdAt: z.string().datetime(), caseContextId: z.string().uuid().optional(), caseContextVersion: z.number().int().positive().optional(), status: z.enum(['complete','streaming','interrupted','failed']).optional(), sources: z.array(z.object({ title: z.string(), url: z.string().url().optional(), doi: z.string().optional(), journal: z.string().optional(), publicationYear: z.number().int().optional(), sourceType: z.enum(['paper','guideline','website']).optional(), librarySource: z.enum(['radiographics','radiopaedia','acr','paper']).optional(), sourceId: z.string().optional() })).max(3).optional(), topics: z.array(z.object({ topicKey: z.string(), title: z.string() })).max(4).optional() });
const SessionSchema = z.object({ sessionId: z.string().uuid(), turnNumber: z.number().int().nonnegative(), messages: z.array(MessageSchema).max(400) });
export type BecqiSession = { sessionId: string; turnNumber: number; messages: BecqiMessage[] };
export const sessionKey = (userId: string) => `becquerel:becqi:v1:${userId}`;
export function freshSession(): BecqiSession { return { sessionId: crypto.randomUUID(), turnNumber: 0, messages: [] }; }
export function readBecqiSession(storage: Pick<Storage, 'getItem'>, userId: string): BecqiSession {
  try {
    const raw = storage.getItem(sessionKey(userId));
    if (!raw || raw.length > 2_000_000) return freshSession();
    const parsed = SessionSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return freshSession();
    return { ...parsed.data, messages: parsed.data.messages.map(m => m.status === 'streaming' ? { ...m, status: 'interrupted' } : m) };
  } catch { return freshSession(); }
}
export function persistBecqiSession(storage: Pick<Storage, 'setItem'>, userId: string, session: BecqiSession) {
  // Retain a practical shift transcript while keeping browser storage bounded.
  let messages = session.messages.slice(-400);
  while (JSON.stringify(messages).length > 1_500_000 && messages.length > 2) messages = messages.slice(2);
  storage.setItem(sessionKey(userId), JSON.stringify({ ...session, messages }));
}
export function clearBecqiSession(storage: Pick<Storage, 'removeItem'>, userId: string) { storage.removeItem(sessionKey(userId)); return freshSession(); }
