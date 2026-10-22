"use client";
import { createContext, useContext, useRef, useEffect, type ReactNode } from 'react';
import { createClient } from '@/lib/supabase/client';
import { createTransientMemory } from '@/lib/ui/transient-memory';
const Context = createContext<ReturnType<typeof createTransientMemory> | null>(null);
export function WorkspaceMemory({ children }: { children: ReactNode }) {
  const memory = useRef<ReturnType<typeof createTransientMemory> | null>(null);
  if (!memory.current) memory.current = createTransientMemory();
  useEffect(() => {
    const current = memory.current!;
    try { const { data } = createClient().auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') current.clear();
      else if (session) current.navigation.authenticated(session.user.id);
    }); return () => data.subscription.unsubscribe(); } catch { /* Transports fail closed if auth is unconfigured. */ }
  }, []);
  return <Context.Provider value={memory.current}>{children}</Context.Provider>;
}
export function useWorkspaceMemory() { return useContext(Context); }
