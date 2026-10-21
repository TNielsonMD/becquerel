'use client';
import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { createClient } from '../supabase/client';
import { createPrivilegedSession } from './browser-state';

const Context = createContext<ReturnType<typeof createPrivilegedSession> | null>(null);
export function PrivilegedSessionProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const session = useMemo(() => createPrivilegedSession(userId), [userId]);
  useEffect(() => {
    let active = true;
    // Defer disposal through StrictMode's setup/cleanup rehearsal.
    const lease = {};
    leases.set(session, lease);
    let subscription: { unsubscribe(): void } | undefined;
    try { subscription = createClient().auth.onAuthStateChange((event, value) => { if (active && (event === 'SIGNED_OUT' || (value && value.user.id !== userId))) session.invalidate(); }).data.subscription; } catch { session.invalidate(); }
    return () => { active = false; subscription?.unsubscribe(); queueMicrotask(() => { if (leases.get(session) === lease) session.dispose(); }); };
  }, [session, userId]);
  return <Context.Provider value={session}>{children}</Context.Provider>;
}
const leases = new WeakMap<object, object>();
const noSubscribe = () => () => {}, noSnapshot = () => 0;
export function useOptionalPrivilegedSession() {
  const session = useContext(Context);
  useSyncExternalStore(session?.subscribe ?? noSubscribe, session?.getSnapshot ?? noSnapshot, session?.getSnapshot ?? noSnapshot);
  return session;
}
export function usePrivilegedSession() {
  const session = useOptionalPrivilegedSession();
  if (!session) throw new Error('Privileged session is unavailable.');
  return session;
}
