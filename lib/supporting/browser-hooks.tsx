"use client";
import { createContext, useContext, useCallback, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { PrivilegedSessionProvider } from "../developer-database/browser-session";
import { createClient } from '../supabase/client';
import { requestSupporting } from './browser-transport';
import { createFeedbackSender } from './feedback-state';
import { createLiteratureSearch } from './search-state';
import { trackInteraction } from '../member-analytics/client';
import type { InteractionAction } from './contracts';
const Owner = createContext<string | null>(null);
export function SupportingUserProvider({ userId, children }: { userId: string; children: ReactNode }) { return <Owner.Provider value={userId}><PrivilegedSessionProvider userId={userId}>{children}</PrivilegedSessionProvider></Owner.Provider>; }
/** Existing server-resolved owner only; no new session state or credential cache. */
export function useInteractionTracking() {
  const userId = useContext(Owner);
  return useCallback((action: InteractionAction, exposureId?: string, topicKey?: string) => trackInteraction(action, exposureId, topicKey, userId ?? undefined), [userId]);
}
const leases = new WeakMap<object, object>();
function useLifetime(controller: { dispose(): void }) {
  useEffect(() => { const lease = {}; leases.set(controller, lease); return () => { queueMicrotask(() => { if (leases.get(controller) === lease) controller.dispose(); }); }; }, [controller]);
}
export function useFeedbackSender(userId: string, caseGeneration: number) {
  const sender = useMemo(() => createFeedbackSender((body, signal) => requestSupporting('feedback', body, { signal, expectedUserId: userId })), [userId, caseGeneration]);
  useLifetime(sender); return sender;
}
export function useLiteratureSearch() {
  const userId = useContext(Owner);
  const controller = useMemo(() => createLiteratureSearch(async (query, signal) => (await requestSupporting('search', { query }, { signal, expectedUserId: userId ?? '' })).results), [userId]);
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  useLifetime(controller);
  useEffect(() => {
    try {
      const { data } = createClient().auth.onAuthStateChange((event, session) => { if (session?.user.id === userId) controller.resume(); else if (event === 'SIGNED_OUT' || session) controller.invalidate(); });
      return () => data.subscription.unsubscribe();
    } catch { /* The direct transport reports configuration/session failure safely. */ }
  }, [controller, userId]);
  return { ...state, userId, search: controller.search, clear: controller.clear };
}
