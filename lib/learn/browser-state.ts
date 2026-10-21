import type { LearnResponse } from '../types';
import { LearnTransportError, learnTopicIdentity } from './browser-transport';
export type LearnTarget = { userId: string; context: string; topicKeys: string[]; source: 'case' | 'deep' };
export type LearnLoadState = { status: 'idle' | 'loading' | 'success' | 'error'; response: LearnResponse | null; error: string; target: LearnTarget | null };
export const idleLearnState = (): LearnLoadState => ({ status: 'idle', response: null, error: '', target: null });
export type LearnWorkspaceIdentity = { mounted: boolean; userId: string; context: string; reviewMode: string; enabled: boolean; activeTab: string; source: 'case' | 'deep'; topicKeys: string[] };
export function isLearnTargetCurrent(target: LearnTarget, current: LearnWorkspaceIdentity): boolean {
  return current.mounted && current.userId === target.userId && current.context === target.context && current.reviewMode === 'full' && current.enabled && current.activeTab === 'learn' && current.source === target.source && JSON.stringify(current.topicKeys) === JSON.stringify(target.topicKeys);
}
export function parseLearnLocation(search: string): { tab: 'learn' | 'revisions' | null; topicKeys?: string[]; invalid?: true } {
  const params = new URLSearchParams(search), tab = params.get('tab') === 'learn' ? 'learn' : params.get('tab') === 'revisions' ? 'revisions' : null;
  if (tab !== 'learn' || !params.has('topic')) return { tab };
  try { if (params.getAll('topic').length !== 1 || params.getAll('tab').length !== 1) throw new Error(); return { tab, topicKeys: learnTopicIdentity([params.get('topic')!]) }; }
  catch { return { tab, invalid: true }; }
}
/** Per mounted workspace. No persistent storage, cross-user state or automatic retry. */
export function createLearnCoordinator(transport: (target: LearnTarget, signal: AbortSignal) => Promise<LearnResponse>, publish: (state: LearnLoadState) => void, isCurrent: (target: LearnTarget) => boolean) {
  let state = idleLearnState();
  let active: { key: string; controller: AbortController; promise: Promise<void> } | undefined, previousKey: string | undefined;
  function cancel() { const old = active; active = undefined; old?.controller.abort(); }
  function set(next: LearnLoadState) { state = next; publish(next); }
  return {
    state: () => state, cancel,
    reset() { cancel(); previousKey = undefined; set(idleLearnState()); },
    restore(response: LearnResponse | null, target: LearnTarget | null) { cancel(); previousKey = target ? JSON.stringify(target) : undefined; set({ status: response ? 'success' : 'idle', response, error: '', target }); },
    invalid() { cancel(); previousKey = undefined; set({ status: 'error', response: null, error: new LearnTransportError('invalid_topic').message, target: null }); },
    load(target: LearnTarget, retry = false): Promise<void> {
      const key = JSON.stringify(target);
      if (active?.key === key) return active.promise;
      if (!retry && previousKey === key && ['success', 'error'].includes(state.status)) return Promise.resolve();
      cancel(); const controller = new AbortController(), slot = { key, controller, promise: Promise.resolve() };
      active = slot; previousKey = key; set({ status: 'loading', response: null, error: '', target });
      slot.promise = (async () => {
        try { controller.signal.throwIfAborted(); const response = await transport(target, controller.signal); if (active === slot && !controller.signal.aborted && isCurrent(target)) set({ status: 'success', response, error: '', target }); }
        catch (error) { if (active === slot && !controller.signal.aborted && isCurrent(target)) set({ status: 'error', response: null, error: error instanceof LearnTransportError ? error.message : new LearnTransportError('generation').message, target }); }
        finally { if (active === slot) active = undefined; }
      })(); return slot.promise;
    },
  };
}
