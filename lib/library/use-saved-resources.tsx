"use client";
import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { createClient } from '../supabase/client';
import { requestResource } from './browser-transport';
import { resourceController } from './browser-state';
const event = 'becquerel:saved-resources-changed';
export function useSavedResources(userId: string, full = false, enabled = true) {
  const controller = useMemo(() => resourceController((collection, method, body, signal) => requestResource(collection, method, body, signal, userId), full, () => window.dispatchEvent(new Event(event))), [userId, full]);
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  useEffect(() => {
    // Disposal is deferred by one microtask so React StrictMode's effect probe
    // reuses the same owner. Actual unmount still aborts all request work.
    if (enabled) void controller.load();
    const refresh = () => { if (enabled) void controller.load(); };
    window.addEventListener('focus', refresh); window.addEventListener(event, refresh);
    return () => { window.removeEventListener('focus', refresh); window.removeEventListener(event, refresh); };
  }, [controller, enabled]);
  useEffect(() => {
    try {
      const { data } = createClient().auth.onAuthStateChange((event, session) => {
        if (session?.user.id === userId) { if (controller.resume() && enabled) void controller.load(); return; }
        if (event === 'SIGNED_OUT' || session) controller.invalidate();
      });
      return () => data.subscription.unsubscribe();
    } catch { /* The transport surfaces missing configuration without fallback. */ }
  }, [controller, userId, enabled]);
  // A lease handles StrictMode cleanup/setup without retaining a dead controller.
  useEffect(() => { const lease = { active: true }; leases.set(controller, lease); return () => { lease.active = false; queueMicrotask(() => { if (leases.get(controller) === lease && !lease.active) controller.dispose(); }); }; }, [controller]);
  return { ...state, retry: controller.load, mutate: controller.mutate };
}
const leases = new WeakMap<object, { active: boolean }>();
type Resources = ReturnType<typeof useSavedResources>;
const Context = createContext<Resources | null>(null);
export function SavedResourcesProvider({ userId, children }: { userId: string; children: ReactNode }) { const resources = useSavedResources(userId); return <Context.Provider value={resources}>{children}</Context.Provider>; }
export function useWorkspaceSavedResources() { const resources = useContext(Context); if (!resources) throw new Error('Saved resources require a workspace.'); return resources; }
export function SavedResourceNotice({ resources }: { resources: Resources }) { return resources.status === 'loading' ? <p role="status">Loading saved resources…</p> : resources.error ? <p role="alert">{resources.error} <button type="button" onClick={() => void resources.retry()}>Retry</button></p> : null; }

export function useOptionalSavedResources() { return useContext(Context); }
