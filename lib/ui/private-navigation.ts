import { learnTopicIdentity } from '../learn/browser-transport';
import { validSection } from '../developer-database/navigation';
export type ViewQuery = Record<string, string>;
export type ViewTarget = { path: string; query: ViewQuery };
const empty: ViewQuery = Object.freeze({});
const fields = new Set(['q', 'filter', 'detail', 'dimension', 'concept', 'page', 'range', 'grain', 'scope', 'sort', 'workflow']);
export function privateViewPath(path: string) {
  const section = path.replace('/developer/database/', '');
  return (path.startsWith('/developer/database/') && validSection(section)) || ['/developer/analytics', '/developer/costs', '/developer/system'].includes(path);
}
export function viewTarget(path: string, query: Record<string, unknown>): ViewTarget {
  if (!privateViewPath(path)) throw Error('Invalid view.');
  const clean: ViewQuery = {};
  for (const [key, value] of Object.entries(query)) {
    if (!fields.has(key) || typeof value !== 'string' || value.length > (key === 'q' ? 180 : 120) || /[\u0000-\u001f]/.test(value)) throw Error('Invalid view.');
    clean[key] = value;
  }
  return { path, query: Object.freeze(clean) };
}
/** Owned by WorkspaceMemory: no URL, history.state, storage, server or module singleton. */
export function createPrivateNavigation() {
  let owner: string | null = null, blocked: string | null = null, version = 0, sequence = 0;
  let topic: { operation: number; topicKeys: string[] } | undefined;
  const views = new Map<string, { entries: ViewQuery[]; index: number }>(), listeners = new Set<() => void>();
  const emit = () => { version++; listeners.forEach(fn => fn()); };
  function clear() { topic = undefined; views.clear(); }
  return {
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    snapshot: () => version,
    activate(userId: string) { if (owner === userId || blocked === userId) return; clear(); owner = userId; blocked = null; emit(); },
    invalidate() { if (owner) blocked = owner; owner = null; clear(); emit(); },
    authenticated(userId: string) { if (owner !== userId) { clear(); owner = userId; blocked = null; emit(); } },
    openTopic(userId: string, key: string) { if (owner !== userId) return false; if (typeof key !== 'string' || !/^[a-zA-Z][a-zA-Z _-]*$/.test(key)) throw Error('Invalid topic.'); const topicKeys = learnTopicIdentity([key]); topic = { operation: ++sequence, topicKeys }; emit(); return true; },
    topic(userId: string) { return owner === userId ? topic : undefined; },
    clearTopic(userId: string) { if (owner === userId && topic) { topic = undefined; emit(); } },
    query(userId: string, path: string) { const history = owner === userId ? views.get(path) : undefined; return history?.entries[history.index] ?? empty; },
    select(userId: string, target: ViewTarget) { if (owner !== userId) return false; const {path,query} = viewTarget(target.path, target.query), history = views.get(path) ?? { entries: [empty], index: 0 }; if (JSON.stringify(history.entries[history.index]) === JSON.stringify(query)) return true; history.entries = [...history.entries.slice(0, history.index + 1), query].slice(-50); history.index = history.entries.length - 1; views.set(path, history); emit(); return true; },
    step(userId: string, path: string, direction: number) { const history = owner === userId ? views.get(path) : undefined; if (history) { history.index = Math.max(0, Math.min(history.entries.length - 1, history.index + direction)); emit(); } },
    canStep(userId: string, path: string, direction: number) { const history = owner === userId ? views.get(path) : undefined; return !!history && history.index + direction >= 0 && history.index + direction < history.entries.length; },
  };
}
