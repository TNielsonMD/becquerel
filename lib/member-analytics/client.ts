'use client';
import { requestSupporting } from '../supporting/browser-transport';
import type { InteractionAction } from '../supporting/contracts';
export function trackInteraction(action: InteractionAction, exposureId?: string, topicKey?: string, expectedUserId?: string) {
  // Every current producer is bound to its existing workspace owner. Never obtain
  // a different account's identity later and attribute an old interaction to it.
  if (!expectedUserId) return;
  try {
    const input = { id: crypto.randomUUID(), action, ...(exposureId ? { exposureId } : {}), ...(topicKey ? { topicKey } : {}) };
    void requestSupporting('interaction', input, { expectedUserId, keepalive: true }).catch(() => {});
  } catch { /* Best effort: UUID/config/session failures never block a UI action. */ }
}
