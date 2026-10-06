import type { BecqiMessage } from './types';
export type BecqiSession = { sessionId: string; turnNumber: number; messages: BecqiMessage[] };
export const sessionKey = (userId: string) => `becquerel:becqi:v1:${userId}`;
export function freshSession(): BecqiSession { return { sessionId: crypto.randomUUID(), turnNumber: 0, messages: [] }; }
/** Remove obsolete locally retained transcripts; never read or write conversation text. */
export function clearBecqiSession(storage: Pick<Storage, 'removeItem'>, userId: string) {
  storage.removeItem(sessionKey(userId));
  return freshSession();
}
