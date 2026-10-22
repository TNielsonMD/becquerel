"use client";
import { requestBecqi } from "@/lib/becqi/browser-transport";
import { createClient } from "@/lib/supabase/client";
import { SavedResourceNotice, useWorkspaceSavedResources } from "@/lib/library/use-saved-resources";
import type { ResourceCollection } from "@/lib/library/browser-transport";
import { normalizeTechnicalNames } from '@/lib/ui/editorial';
import { memo, useEffect, useRef, useState } from 'react';
import { ArrowUp, Maximize2, Minimize2, Minus, ChevronUp, Square, Trash2, Copy, Check, ExternalLink, BookOpen } from 'lucide-react';
import Image from 'next/image';
import { TopicLink } from "./PrivateNavigation";
import Link from 'next/link';
import becqiHead from '@/public/images/becqi-head.png';
import type { ReviewMode } from '@/lib/types';
import type { ActiveCaseContext } from '@/lib/case-context/types';
import type { BecqiMessage } from '@/lib/becqi/types';
import { clearBecqiSession, freshSession, type BecqiSession } from '@/lib/becqi/session';
import { readBecqiStream } from '@/lib/becqi/stream-client';
import { resourceLink } from '@/lib/security/resource-link';
import { BecqiMarkdown } from './BecqiMarkdown';
import { createPacedReveal } from '@/lib/ui/paced-reveal';
import type { BecqiDisplayState } from '@/lib/ui/right-column';
import { useWorkspaceMemory } from './WorkspaceMemory';
import { copyCurrentReport } from '@/lib/ui/copy-report';
import { resourceSaveTarget } from '@/lib/ui/resource-save';

type Props = { caseContext: ActiveCaseContext | null; userId: string; reviewMode: ReviewMode; displayState?: BecqiDisplayState; onDisplayChange?: (state: BecqiDisplayState) => void };
export const BecqiPanel = memo(function BecqiPanel({ caseContext, userId, reviewMode, displayState = 'minimized', onDisplayChange }: Props) {
  const memory = useWorkspaceMemory();
  const minimized = displayState === 'minimized', focused = displayState === 'focus';
  const displayRef = useRef(displayState); displayRef.current = displayState;
  const [reveal, setReveal] = useState<{ id: string; text: string } | null>(null);
  const revealQueue = useRef<ReturnType<typeof createPacedReveal> | null>(null);
  const providerComplete = useRef(false);
  const [session, setSession] = useState<BecqiSession | null>(null);
  const [storedUserId, setStoredUserId] = useState<string | null>(null);
  const [draft, setDraft] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [awayFromLatest, setAwayFromLatest] = useState(false);
  const [copiedAnswer, setCopiedAnswer] = useState<string | null>(null);
  useEffect(() => { if (!copiedAnswer) return; const timer = setTimeout(() => setCopiedAnswer(null), 1800); return () => clearTimeout(timer); }, [copiedAnswer]);
  const savedResources = useWorkspaceSavedResources();
  const saved = new Set([...savedResources.topicKeys, ...savedResources.articleKeys]);
  const saving = new Set([...savedResources.pending].map(key => key.slice(key.indexOf(':') + 1)));

  const controller = useRef<AbortController | null>(null), generating = useRef(false), atBottom = useRef(true);
  const scrollRef = useRef<HTMLDivElement>(null), inputRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    setBusy(false); setReveal(null); setDraft(''); setError(''); setCopiedAnswer(null); revealQueue.current = null;
    try { setSession(memory?.read<BecqiSession>(userId, 'becqi') ?? clearBecqiSession(window.sessionStorage, userId)); } catch { setSession(freshSession()); }
    setStoredUserId(userId);
    return () => { controller.current?.abort(); controller.current = null; revealQueue.current?.dispose(); generating.current = false; };
  }, [userId]);
  useEffect(() => {
    let active=true;
    const subscription=createClient().auth.onAuthStateChange((event,value)=>{
      if(!active || !(event==='SIGNED_OUT' || (value && value.user.id!==userId)))return;
      controller.current?.abort();controller.current=null;revealQueue.current?.dispose();revealQueue.current=null;generating.current=false;
      memory?.clear();setSession(null);setStoredUserId(null);setReveal(null);setBusy(false);setDraft('');setError('Sign in again to ask Becqi.');
    }).data.subscription;
    return ()=>{active=false;subscription.unsubscribe();};
  },[userId,memory]);
  useEffect(() => { if (session && storedUserId === userId) memory?.write(userId, 'becqi', { ...session, messages: session.messages.map(m => m.status === 'streaming' ? { ...m, status: 'interrupted' } : m) }); }, [memory, session, storedUserId, userId]);
  useEffect(() => { if (!minimized && atBottom.current && scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight; }, [session, reveal, minimized]);
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = '0px';
    input.style.height = `${Math.max(24, Math.min(140, input.scrollHeight))}px`;
  }, [draft, minimized]);
  function updateMessage(id: string, change: Partial<BecqiMessage> | ((message: BecqiMessage) => Partial<BecqiMessage>)) {
    setSession(current => current && { ...current, messages: current.messages.map(m => m.id === id ? { ...m, ...(typeof change === 'function' ? change(m) : change) } : m) });
  }
  async function submit(question = draft) {
    if (!session || storedUserId !== userId || generating.current || !question.trim()) return;
    if (minimized) onDisplayChange?.('open');
    generating.current = true; setBusy(true); setError(''); setDraft(''); atBottom.current = true;
    const abort = new AbortController(); controller.current = abort;
    const assistantId = crypto.randomUUID();
    providerComplete.current = false;
    setReveal({ id: assistantId, text: '' });
    const queue = createPacedReveal(text => { if (controller.current === abort) setReveal({ id: assistantId, text }); }, undefined, window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    revealQueue.current = queue;
    const timestamp = new Date().toISOString();
    // Snapshot is serialized immediately; subsequent workspace changes never mutate this request.
    const snapshot = caseContext ? structuredClone(caseContext) : null;
    const caseMeta = snapshot ? { caseContextId: snapshot.id, caseContextVersion: snapshot.version } : {};
    const turnNumber = session.turnNumber + 1;
    const messages: BecqiMessage[] = [...session.messages, { id: crypto.randomUUID(), role: 'user', content: question.trim(), createdAt: timestamp, ...caseMeta }, { id: assistantId, role: 'assistant', content: '', createdAt: timestamp, status: 'streaming', ...caseMeta }];
    const body = JSON.stringify({ message: question.trim(), reviewMode, caseContext: snapshot, sessionId: session.sessionId, turnNumber,
      shownResourceIds: [...new Set(session.messages.flatMap(m => m.resources?.map(r => r.id) ?? []))].slice(-100),
      history: session.messages.filter(m => m.content && m.status !== 'failed' && m.status !== 'interrupted').slice(-20).map(m => ({ role: m.role, content: m.content.slice(0, 24_000), ...(m.caseContextId ? { caseContextId: m.caseContextId, caseContextVersion: m.caseContextVersion } : {}) })) });
    setSession({ ...session, turnNumber, messages });
    try {
      const response = await requestBecqi(body, abort.signal, userId);
      await readBecqiStream(response, event => {
        if (abort.signal.aborted) return;
        if (event.type === 'delta') { updateMessage(assistantId, m => ({ content: m.content + event.text })); queue.append(event.text); }
        if (event.type === 'resources') updateMessage(assistantId, { sources: event.sources, topics: event.topics, resources: event.resources });
        if (event.type === 'done') { providerComplete.current = true; updateMessage(assistantId, { status: 'complete' }); }
      });
      await queue.finish();
    } catch (caught) {
      if (controller.current !== abort) return;
      queue.flush();
      updateMessage(assistantId, { status: abort.signal.aborted ? 'interrupted' : 'failed' });
      if (!abort.signal.aborted) setError(caught instanceof Error ? caught.message : "Becqi couldn't complete that response. Try again.");
    } finally {
      queue.dispose();
      if (controller.current === abort) { generating.current = false; controller.current = null; revealQueue.current = null; setReveal(null); setBusy(false); if (displayRef.current !== 'minimized') inputRef.current?.focus({ preventScroll: true }); }
    }
  }
  function stopResponse() {
    if (!providerComplete.current) controller.current?.abort();
    // Keep already received text. Completed answers flush immediately; active requests abort.
    revealQueue.current?.flush();
  }
  async function saveReference(key: string, collection: ResourceCollection, body: object) {
    if (saved.has(key)) return;
    await savedResources.mutate(collection, key, 'POST', body);
  }
  function clearChat() {
    if (busy || !window.confirm('Clear the Becqi chat for this session?')) return;
    try { setSession(clearBecqiSession(window.sessionStorage, userId)); } catch { setSession(freshSession()); }
    setError(''); setDraft('');
  }
  const visibleSession = storedUserId === userId ? session : null;
  const prompts = caseContext ? ['What am I missing?', 'Differential?', 'Explain this case', 'Teach me'] : ['Give me a primer on O-RADS MRI', 'Differential for tree-in-bud nodules', 'Bosniak IIF versus III'];
  const caseIds = [...new Set([...(visibleSession?.messages ?? []).map(m => m.caseContextId).filter((id): id is string => Boolean(id)), ...(caseContext ? [caseContext.id] : [])])];
  const contextLabel = (id?: string, version?: number) => id ? `Case ${caseIds.indexOf(id) + 1} · report version ${version ?? 1}` : 'General radiology';
  const lastQuestion = [...(visibleSession?.messages ?? [])].reverse().find(m => m.role === 'user')?.content;
  return <section className={`card becqi-card ${minimized ? 'becqi-compact' : ''}`} aria-labelledby="becqi-title">
    <SavedResourceNotice resources={savedResources} />
    <div className="card-header" hidden={minimized}><h2 className="card-title" id="becqi-title"><Image className="becqi-avatar" src={becqiHead} width={30} height={30} alt="" sizes="30px"/> Becqi</h2><div className="panel-actions">
      {onDisplayChange && <button type="button" className="panel-icon-button" onClick={() => onDisplayChange('minimized')} aria-label="Minimize Becqi" title="Minimize Becqi"><Minus size={16}/></button>}
      {onDisplayChange && <button type="button" className="panel-icon-button" onClick={() => onDisplayChange(focused ? 'open' : 'focus')} aria-label={focused ? 'Return to split view' : 'Expand Becqi reading view'} title={focused ? 'Return to split view' : 'Expand Becqi reading view'} aria-pressed={focused}>{focused ? <Minimize2 size={16}/> : <Maximize2 size={16}/>}</button>}
      <button type="button" className="panel-icon-button" onClick={clearChat} disabled={busy || !visibleSession?.messages.length} aria-label="Clear Becqi chat" title="Clear chat"><Trash2 size={15}/></button>
    </div></div>
    <div className="becqi-learning-link" hidden={minimized}><Link href="/profile/library">Open Library</Link></div>
    <p className="becqi-context" hidden={minimized}>{contextLabel(caseContext?.id, caseContext?.version)}{caseContext && ' · Current report context'}</p>
    <div hidden={minimized} className="becqi-transcript" ref={scrollRef} tabIndex={0} aria-label="Becqi conversation" onScroll={() => { if (minimized) return; const el = scrollRef.current; if (el) { atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48; setAwayFromLatest(!atBottom.current); } }}>
      {!visibleSession?.messages.length && <div className="becqi-empty"><p>Becqi uses the current report context to explain findings, teach radiology concepts, and discover topics or articles you can save to Library. You can also ask general radiology questions.</p><div className="becqi-prompts">{prompts.map(p => <button className="secondary-button" type="button" key={p} onClick={() => void submit(p)} disabled={!visibleSession}>{p}</button>)}</div></div>}
      {visibleSession?.messages.map((message, index) => { const content = reveal?.id === message.id ? reveal.text : message.content; return <article className={`becqi-message ${message.role}`} key={message.id}>
        {(index === 0 || visibleSession!.messages[index - 1].caseContextId !== message.caseContextId || visibleSession!.messages[index - 1].caseContextVersion !== message.caseContextVersion) && <div className="becqi-context-divider">{contextLabel(message.caseContextId, message.caseContextVersion)}</div>}
        {message.role === 'user' && <span className="becqi-role">You</span>}
        {content ? <BecqiMarkdown content={content}/> : message.status === 'streaming' || (busy && reveal?.id === message.id) ? <p className="becqi-thinking" role="status">Thinking…</p> : null}
        {message.role === 'assistant' && message.content && <button type="button" className="secondary-button answer-copy" disabled={message.status === 'streaming' || busy && reveal?.id === message.id} onClick={() => void copyCurrentReport(message.content, navigator.clipboard).then(result => { if (result === 'copied') setCopiedAnswer(message.id); else if (result === 'failed') setError('Could not copy this answer. Select and copy the text manually.'); })}>{copiedAnswer === message.id ? <Check size={14}/> : <Copy size={14}/>} {copiedAnswer === message.id ? 'Copied' : 'Copy answer'}</button>}
        {(message.status === 'interrupted' || message.status === 'failed') && <small>Response {message.status === 'failed' ? 'incomplete' : 'stopped'}.</small>}
        {message.resources?.map(resource => {
          const target = resourceSaveTarget(resource);
          const key = resource.type === 'learn_topic' ? resource.id : `${resource.type === 'radiographics_article' ? 'radiographics' : resource.type}:${resource.id}`;
          const href = resourceLink(resource.url || (resource.doi ? `https://doi.org/${resource.doi}` : ''), resource.type === 'radiographics_article' ? 'radiographics' : resource.type === 'radiopaedia' ? 'radiopaedia' : 'paper', resource.type === 'paper' ? resource.id : undefined);
          const label = resource.type === 'radiographics_article' ? 'RadioGraphics' : resource.type === 'radiopaedia' ? 'Radiopaedia' : resource.type === 'learn_topic' ? 'Becquerel Learn' : 'Paper';
          return <div className="becqi-source" key={key}><small>{label}</small><strong>{normalizeTechnicalNames(resource.title)}</strong>
            {(resource.journal || resource.publicationYear) && <small>{[resource.journal, resource.publicationYear].filter(Boolean).join(' · ')}</small>}
            {resource.doi && <small>DOI: {resource.doi}</small>}{resource.pmid && <small>PMID: {resource.pmid}</small>}
            {!!resource.matchedConcepts.length && <small>Relevant to: {resource.matchedConcepts.join(' · ')}</small>}
            <div>{resource.type === 'learn_topic' ? <TopicLink topicKey={resource.id}><BookOpen size={14} aria-hidden="true"/> Open topic</TopicLink> : href && <a href={href} target="_blank" rel="noopener noreferrer">Open article <ExternalLink size={14} aria-hidden="true"/></a>}{target && <button type="button" className="secondary-button" disabled={savedResources.status !== 'ready' || saved.has(key) || saving.has(key)} onClick={() => void saveReference(target.key, target.collection, target.body)}>{saved.has(key) ? 'Saved' : saving.has(key) ? 'Saving…' : 'Save to Library'}</button>}</div>
          </div>;
        })}
        {message.topics?.map(topic => <div className="becqi-source" key={topic.topicKey}><strong>{normalizeTechnicalNames(topic.title)}</strong><TopicLink topicKey={topic.topicKey}><BookOpen size={14} aria-hidden="true"/> Open topic</TopicLink><button type="button" className="secondary-button" disabled={savedResources.status !== 'ready' || saved.has(topic.topicKey) || saving.has(topic.topicKey)} onClick={() => void saveReference(topic.topicKey, 'topics', { topicKey: topic.topicKey, source: 'becqi' })}>{saved.has(topic.topicKey) ? 'Saved' : saving.has(topic.topicKey) ? 'Saving…' : 'Save to Library'}</button></div>)}
        {message.sources?.map(source => { const href = source.librarySource && resourceLink(source.url, source.librarySource, source.librarySource === 'paper' ? source.sourceId : undefined); const key = `${source.librarySource}:${source.sourceId}`; return <div className="becqi-source" key={key}><strong>{source.title}</strong>{source.journal && <small>{source.journal}</small>}{source.doi && <small>DOI: {source.doi}</small>}<div>{href && <a href={href} target="_blank" rel="noopener noreferrer">Open article <ExternalLink size={14} aria-hidden="true"/></a>}{source.librarySource === 'paper' && source.sourceId && <button type="button" className="secondary-button" disabled={savedResources.status !== 'ready' || saved.has(key) || saving.has(key)} onClick={() => void saveReference(key, 'articles', { sourceType: 'paper', sourceId: source.sourceId })}>{saved.has(key) ? 'Saved' : saving.has(key) ? 'Saving…' : 'Save paper'}</button>}</div></div>; })}
      </article>; })}
    </div>
    {error && <div className="becqi-error" hidden={minimized} role="alert">{error} {lastQuestion && <button type="button" className="secondary-button" disabled={busy} onClick={() => void submit(lastQuestion)}>Retry</button>}</div>}
    {!minimized && awayFromLatest && <button type="button" className="secondary-button jump-latest" onClick={() => { if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight; atBottom.current = true; setAwayFromLatest(false); }}>Return to latest</button>}
    <form className="becqi-composer" aria-label={minimized ? 'Becqi compact composer' : 'Becqi composer'} onSubmit={e => { e.preventDefault(); void submit(); }}>
      {minimized && <button type="button" className={`becqi-open-button ${busy ? 'is-responding' : ''}`} aria-label="Open Becqi" title={busy ? 'Open Becqi — responding' : 'Open Becqi'} onClick={() => onDisplayChange?.('open')}><Image className="becqi-avatar" src={becqiHead} width={30} height={30} alt="" sizes="30px"/><ChevronUp size={10}/></button>}
      <textarea ref={inputRef} aria-label="Ask Becqi" placeholder="Ask Becqi…" value={draft} maxLength={12_000} rows={1} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void submit(); } }}/>
      {busy ? <button type="button" className="composer-action" aria-label="Stop Becqi response" title="Stop response" onClick={stopResponse}><Square size={15} fill="currentColor"/></button> : <button type="submit" className="composer-action" disabled={!visibleSession || !draft.trim()} aria-label="Send to Becqi" title="Send"><ArrowUp size={19}/></button>}
    </form>
    <span className="sr-only" role="status">{busy ? 'Becqi is responding.' : 'Becqi is ready.'}</span>
  </section>;
});
