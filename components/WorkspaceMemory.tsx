"use client";
import { createContext, useContext, useRef, type ReactNode } from 'react';
import { createTransientMemory } from '@/lib/ui/transient-memory';
const Context = createContext<ReturnType<typeof createTransientMemory> | null>(null);
export function WorkspaceMemory({ children }: { children: ReactNode }) {
  const memory = useRef<ReturnType<typeof createTransientMemory> | null>(null);
  if (!memory.current) memory.current = createTransientMemory();
  return <Context.Provider value={memory.current}>{children}</Context.Provider>;
}
export function useWorkspaceMemory() { return useContext(Context); }
