'use client';
import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode, type FormHTMLAttributes } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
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
  const session = useOptionalPrivilegedSession(), userId = explicitOwner ?? session?.owner ?? '', navigation = usePrivateNavigation(userId), router = useRouter();
  return <Link href="/revisions?tab=learn" className={className} prefetch={false} onClick={event => {
    event.preventDefault();
    if (session?.blocked) return;
    try { if (navigation?.openTopic(userId, topicKey)) router.push('/revisions?tab=learn'); } catch { /* Invalid topics never navigate or generate. */ }
  }}>{children}</Link>;
}
export function usePrivateView(path: string) {
  const session = useOptionalPrivilegedSession(), userId = session?.owner ?? '', navigation = usePrivateNavigation(userId), router = useRouter();
  return { query: navigation?.query(userId, path) ?? {}, navigate(target: ViewTarget) { if (!session?.blocked && navigation?.select(userId, target) && target.path !== path) router.push(target.path); },
    history: <div className="console-pagination"><button type="button" disabled={!navigation?.canStep(userId, path, -1)} onClick={() => navigation?.step(userId, path, -1)}>Back in view</button><button type="button" disabled={!navigation?.canStep(userId, path, 1)} onClick={() => navigation?.step(userId, path, 1)}>Forward in view</button></div>, path };
}
const ViewContext = createContext<ReturnType<typeof usePrivateView> | null>(null);
export const PrivateViewProvider = ViewContext.Provider;
export function ViewLink({ target, children, ...props }: { target: ViewTarget; children: ReactNode; className?: string; title?: string }) {
  const view = useContext(ViewContext);
  return <Link {...props} href={target.path} prefetch={false} onClick={event => { event.preventDefault(); view?.navigate(target); }}>{children}</Link>;
}
export function ViewForm({ children, merge = false, ...props }: Omit<FormHTMLAttributes<HTMLFormElement>, 'onSubmit' | 'method' | 'action'> & { merge?: boolean }) {
  const view = useContext(ViewContext);
  return <form {...props} method="post" onSubmit={event => { event.preventDefault(); if (!view) return; const query = merge ? { ...view.query } : {}; for (const [key, value] of new FormData(event.currentTarget)) if (typeof value === 'string') query[key] = value; delete query.page; try { view.navigate({ path: view.path, query }); } catch { /* Invalid controls fail closed. */ } }}>{children}</form>;
}
