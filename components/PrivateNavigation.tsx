'use client';
import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode, type FormHTMLAttributes } from 'react';
import Link from 'next/link';
import { useWorkspaceMemory } from './WorkspaceMemory';
import { useOptionalPrivilegedSession } from '@/lib/developer-database/browser-session';
import type { ViewTarget } from '@/lib/ui/private-navigation';
const noop = () => () => {}, zero = () => 0;
export function usePrivateNavigation(userId: string) {
  const navigation = useWorkspaceMemory()?.navigation;
  useSyncExternalStore(navigation?.subscribe ?? noop, navigation?.snapshot ?? zero, zero);
  useEffect(() => { if (userId) navigation?.activate(userId); }, [navigation, userId]);
  return navigation;
}
export function TopicLink({ topicKey, userId: explicitOwner, children, className }: { topicKey: string; userId?: string; children: ReactNode; className?: string }) {
  const session = useOptionalPrivilegedSession(), userId = explicitOwner ?? session?.owner ?? '', navigation = usePrivateNavigation(userId);
  return <Link href="/revisions?tab=learn" className={className} prefetch={false} onClick={event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    try { if (session?.blocked || !navigation?.openTopic(userId, topicKey)) event.preventDefault(); } catch { event.preventDefault(); /* Invalid topics never navigate or generate. */ }
  }}>{children}</Link>;
}
export function usePrivateView(path: string) {
  const session = useOptionalPrivilegedSession(), userId = session?.owner ?? '', navigation = usePrivateNavigation(userId);
  return { query: navigation?.query(userId, path) ?? {}, navigate(target: ViewTarget) { return !session?.blocked && navigation?.select(userId, target); },
    history: <div className="console-pagination"><button type="button" disabled={!navigation?.canStep(userId, path, -1)} onClick={() => navigation?.step(userId, path, -1)}>Back in view</button><button type="button" disabled={!navigation?.canStep(userId, path, 1)} onClick={() => navigation?.step(userId, path, 1)}>Forward in view</button></div>, path };
}
const ViewContext = createContext<ReturnType<typeof usePrivateView> | null>(null);
export const PrivateViewProvider = ViewContext.Provider;
export function ViewLink({ target, children, ...props }: { target: ViewTarget; children: ReactNode; className?: string; title?: string }) {
  const view = useContext(ViewContext);
  return <Link {...props} href={target.path} prefetch={false} onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; if (!view?.navigate(target) || target.path === view.path) event.preventDefault(); }}>{children}</Link>;
}
export function ViewForm({ children, merge = false, ...props }: Omit<FormHTMLAttributes<HTMLFormElement>, 'onSubmit' | 'method' | 'action'> & { merge?: boolean }) {
  const view = useContext(ViewContext);
  return <form {...props} method="post" onSubmit={event => { event.preventDefault(); if (!view) return; const query = merge ? { ...view.query } : {}; const seen = new Set<string>(); for (const [key, value] of new FormData(event.currentTarget)) { if (seen.has(key) || typeof value !== 'string') return; seen.add(key); query[key] = value; } delete query.page; try { view.navigate({ path: view.path, query }); } catch { /* Invalid controls fail closed. */ } }}>{children}</form>;
}
