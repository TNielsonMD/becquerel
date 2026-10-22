"use client";
import { useEffect, useRef, useState } from 'react';
import { usePrivateNavigation } from '@/components/PrivateNavigation';
import { useSearchParams } from 'next/navigation';
import { createClient } from '../supabase/client';
import type { LearnResponse, ReviewMode } from '../types';
import { requestBrowserLearn, LearnTransportError } from './browser-transport';
import { createLearnCoordinator, idleLearnState, isLearnTargetCurrent, parseLearnLocation, type LearnTarget } from './browser-state';

type Intent = { source: 'case' | 'deep'; topicKeys: string[]; invalid?: boolean };
type Options = { userId: string; context: string; reviewMode: ReviewMode; enabled: boolean; activeTab: 'learn' | 'revisions'; topicKeys: string[]; initialCaseLearn: LearnResponse | null; onTab: (tab: 'learn' | 'revisions') => void };

/** Only case-linked content joins existing tab-local workspace memory. */
export function useBrowserLearn(options: Options) {
  const navigation = usePrivateNavigation(options.userId), opened = navigation?.topic(options.userId);
  const search = useSearchParams().toString();
  const [state, setState] = useState(idleLearnState), [intent, setIntent] = useState<Intent>({ source: 'case', topicKeys: [] });
  const [initialized, setInitialized] = useState(false), [blocked, setBlocked] = useState(false);
  const latest = useRef({ options, intent }); latest.current = { options, intent };
  const mounted = useRef(false), lease = useRef(0);
  const caseCache = useRef<{ userId: string; context: string; response: LearnResponse } | null>(options.initialCaseLearn ? { userId: options.userId, context: options.context, response: options.initialCaseLearn } : null);
  const coordinator = useRef<ReturnType<typeof createLearnCoordinator> | null>(null);
  if (!coordinator.current) coordinator.current = createLearnCoordinator(
    (target, signal) => requestBrowserLearn(target.topicKeys, signal, target.userId),
    next => { if (!mounted.current) return; if (next.status === 'success' && next.target?.source === 'case') caseCache.current = { userId: next.target.userId, context: next.target.context, response: next.response! }; setState(next); },
    target => { const { options: current, intent: wanted } = latest.current; return isLearnTargetCurrent(target, { mounted: mounted.current, userId: current.userId, context: current.context, reviewMode: current.reviewMode, enabled: current.enabled, activeTab: current.activeTab, source: wanted.source, topicKeys: wanted.source === 'deep' ? wanted.topicKeys : current.topicKeys }); },
  );
  const loader = coordinator.current;
  function updateIntent(next: Intent) { latest.current.intent = next; setIntent(next); }
  useEffect(() => {
    mounted.current = true; const current = ++lease.current;
    return () => { mounted.current = false; queueMicrotask(() => { if (lease.current === current) loader.cancel(); }); };
  }, [loader]);
  useEffect(() => {
    try {
      const { data } = createClient().auth.onAuthStateChange((event, session) => {
        if (session?.user.id === options.userId) { setBlocked(false); return; }
        if (event !== 'SIGNED_OUT' && !session) return;
        caseCache.current = null; loader.reset(); setBlocked(true);
        setState({ status: 'error', response: null, error: new LearnTransportError('session').message, target: null });
      });
      return () => data.subscription.unsubscribe();
    } catch { /* Missing configuration/session is reported safely by the transport. */ }
  }, [options.userId, loader]);
  const previousContext = useRef({ userId: options.userId, context: options.context, reviewMode: options.reviewMode, enabled: options.enabled });
  useEffect(() => {
    const previous = previousContext.current;
    if (previous.userId !== options.userId || previous.context !== options.context || previous.reviewMode !== options.reviewMode || previous.enabled !== options.enabled) { navigation?.clearTopic(options.userId); loader.reset(); caseCache.current = null; updateIntent({ source: 'case', topicKeys: [] }); }
    previousContext.current = { userId: options.userId, context: options.context, reviewMode: options.reviewMode, enabled: options.enabled };
  }, [options.userId, options.context, options.reviewMode, options.enabled, loader]);
  useEffect(() => {
    // Legacy topic URLs remain a temporary explicit exception; new links use memory.
    const location = parseLearnLocation(search); setInitialized(true);
    if (location.tab === 'revisions') latest.current.options.onTab('revisions');
    if (location.tab === 'learn' && latest.current.options.reviewMode === 'full' && latest.current.options.enabled) latest.current.options.onTab('learn');
    if (opened) { latest.current.options.onTab('learn'); updateIntent({ source: 'deep', topicKeys: opened.topicKeys }); return; }
    updateIntent(location.topicKeys || location.invalid ? { source: 'deep', topicKeys: location.topicKeys ?? [], invalid: location.invalid } : { source: 'case', topicKeys: [] });
  }, [search, options.userId, opened]);
  const topicIdentity = JSON.stringify(options.topicKeys);
  useEffect(() => {
    if (intent !== latest.current.intent) return;
    if (!initialized || blocked || options.reviewMode !== 'full' || !options.enabled || options.activeTab !== 'learn') { loader.cancel(); return; }
    if (intent.invalid) { loader.invalid(); return; }
    const topicKeys = intent.source === 'deep' ? intent.topicKeys : options.topicKeys;
    if (!topicKeys.length) { loader.restore(null, null); return; }
    const target: LearnTarget = { userId: options.userId, context: options.context, topicKeys, source: intent.source }, cache = caseCache.current;
    if (target.source === 'case' && cache?.userId === target.userId && cache.context === target.context && JSON.stringify(cache.response.topics.map(topic => topic.topicKey)) === JSON.stringify(topicKeys)) loader.restore(cache.response, target);
    else void loader.load(target);
  }, [initialized, blocked, options.userId, options.context, options.reviewMode, options.enabled, options.activeTab, topicIdentity, intent, loader]);
  function resetLearn() { navigation?.clearTopic(options.userId); loader.reset(); caseCache.current = null; updateIntent({ source: 'case', topicKeys: [] }); }
  function retryLearn() { const target = loader.state().target; if (target && !blocked) void loader.load(target, true); }
  const eligible = options.reviewMode === 'full' && options.enabled, wantedKeys = intent.source === 'deep' ? intent.topicKeys : options.topicKeys;
  const valid = state.target && state.target.userId === options.userId && state.target.context === options.context && state.target.source === intent.source && JSON.stringify(state.target.topicKeys) === JSON.stringify(wantedKeys);
  return { learn: eligible && valid ? state.response : null, learning: eligible && (state.status === 'loading' || (!initialized && options.activeTab === 'learn')), learnError: eligible ? state.error : '', retryLearn: state.target && !intent.invalid && !blocked ? retryLearn : undefined, resetLearn,
    cachedCaseLearn: caseCache.current?.userId === options.userId && caseCache.current.context === options.context ? caseCache.current.response : null };
}
