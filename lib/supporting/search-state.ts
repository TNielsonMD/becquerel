import type { SuggestedReadingResource } from '../types';
import { SupportingTransportError } from './browser-transport';
export type LiteratureSearchState = { results: SuggestedReadingResource[] | null; searching: boolean; error: string; searchedQuery: string; blocked: boolean };
const initial = (): LiteratureSearchState => ({ results: null, searching: false, error: '', searchedQuery: '', blocked: false });
export function createLiteratureSearch(load: (query: string, signal: AbortSignal) => Promise<SuggestedReadingResource[]>) {
  let state = initial(), generation = 0, disposed = false, controller: AbortController | undefined;
  const listeners = new Set<() => void>();
  const publish = (next: LiteratureSearchState) => { if (!disposed) { state = next; for (const listener of listeners) listener(); } };
  function clear() { generation++; controller?.abort(); publish({ ...initial(), blocked: state.blocked }); }
  function invalidate() { clear(); publish({ ...initial(), blocked: true, error: 'Sign in again to search educational articles.' }); }
  async function search(query: string, local: SuggestedReadingResource[]) {
    if (disposed || state.blocked) return;
    clear(); const clean = query.trim();
    if (clean.length < 2) return;
    const current = ++generation; controller = new AbortController(); const signal = controller.signal;
    publish({ ...state, searchedQuery: clean, searching: true });
    try {
      if (clean.length > 180) throw new Error();
      const remote = await load(clean, signal);
      if (current !== generation || signal.aborted || disposed) return;
      publish({ ...state, searching: false, results: [...new Map([...remote, ...local].map(resource => [resource.url, resource])).values()] });
    } catch (error) {
      if (current !== generation || signal.aborted || disposed) return;
      if (error instanceof SupportingTransportError && ['session', 'authentication', 'membership'].includes(error.code)) { invalidate(); return; }
      publish({ ...state, searching: false, results: local, error: 'Article search is unavailable. Local matches are shown below; use Search to retry.' });
    }
  }
  return { search, clear, invalidate, resume() { if (state.blocked) publish(initial()); }, getSnapshot: () => state, subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }, dispose() { disposed = true; generation++; controller?.abort(); listeners.clear(); } };
}
