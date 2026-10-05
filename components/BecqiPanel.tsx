"use client";
import { memo, useEffect, useRef, useState } from 'react';
import { ArrowUp, Maximize2, Minimize2, Square, Trash2 } from 'lucide-react';
import Image from 'next/image';
import becqiHead from '@/public/images/becqi-head.png';
import type { ReviewMode } from '@/lib/types';
import type { ActiveCaseContext } from '@/lib/case-context/types';
import type { BecqiMessage } from '@/lib/becqi/types';
import { clearBecqiSession, freshSession, persistBecqiSession, readBecqiSession, type BecqiSession } from '@/lib/becqi/session';
import { readBecqiStream } from '@/lib/becqi/stream-client';
import { BecqiMarkdown, safeLink } from './BecqiMarkdown';

type Props = { caseContext: ActiveCaseContext | null; userId: string; reviewMode: ReviewMode; focused?: boolean; onToggleFocus?: () => void };
export const BecqiPanel = memo(function BecqiPanel({ caseContext, userId, reviewMode, focused = false, onToggleFocus }: Props) {
  const [session, setSession] = useState<BecqiSession | null>(null);
  const [storedUserId, setStoredUserId] = useState<string | null>(null);
  const [draft, setDraft] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''), [storageWarning, setStorageWarning] = useState('');
  const [saved, setSaved] = useState<Set<string>>(new Set()), [saving, setSaving] = useState<Set<string>>(new Set());
  const controller = useRef<AbortController | null>(null), generating = useRef(false), atBottom = useRef(true);
  const scrollRef = useRef<HTMLDivElement>(null), inputRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { try { setSession(readBecqiSession(window.sessionStorage, userId)); } catch { setSession(freshSession()); setStorageWarning('Chat cannot be kept through refresh in this browser.'); } setStoredUserId(userId); return () => controller.current?.abort(); }, [userId]);
  useEffect(() => {
    if (!session || storedUserId !== userId) return;
    try { persistBecqiSession(window.sessionStorage, userId, session); }
    catch { setStorageWarning('Chat is available on this page, but could not be kept through refresh.'); }
  }, [session, userId, storedUserId]);
  useEffect(() => { if (atBottom.current && scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight; }, [session]);
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = '0px';
    input.style.height = `${Math.max(24, Math.min(140, input.scrollHeight))}px`;
  }, [draft]);
  function updateMessage(id: string, change: Partial<BecqiMessage> | ((message: BecqiMessage) => Partial<BecqiMessage>)) {
    setSession(current => current && { ...current, messages: current.messages.map(m => m.id === id ? { ...m, ...(typeof change === 'function' ? change(m) : change) } : m) });
  }
  async function submit(question = draft) {
    if (!session || storedUserId !== userId || generating.current || !question.trim()) return;
    generating.current = true; setBusy(true); setError(''); setDraft(''); atBottom.current = true;
    const abort = new AbortController(); controller.current = abort;
    const assistantId = crypto.randomUUID(); const timestamp = new Date().toISOString();
    // Snapshot is serialized immediately; subsequent workspace changes never mutate this request.
    const snapshot = caseContext ? structuredClone(caseContext) : null;
    const caseMeta = snapshot ? { caseContextId: snapshot.id, caseContextVersion: snapshot.version } : {};
    const turnNumber = session.turnNumber + 1;
    const messages: BecqiMessage[] = [...session.messages, { id: crypto.randomUUID(), role: 'user', content: question.trim(), createdAt: timestamp, ...caseMeta }, { id: assistantId, role: 'assistant', content: '', createdAt: timestamp, status: 'streaming', ...caseMeta }];
    const body = JSON.stringify({ message: question.trim(), reviewMode, caseContext: snapshot, sessionId: session.sessionId, turnNumber,
      history: session.messages.filter(m => m.content && m.status !== 'failed' && m.status !== 'interrupted').slice(-20).map(m => ({ role: m.role, content: m.content.slice(0, 24_000), ...(m.caseContextId ? { caseContextId: m.caseContextId, caseContextVersion: m.caseContextVersion } : {}) })) });
    setSession({ ...session, turnNumber, messages });
    try {
      const response = await fetch('/api/becqi', { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', body, signal: abort.signal });
      if (!response.ok) { const result = await response.json().catch(() => ({})); throw new Error(result.error || "Becqi couldn't complete that response. Try again."); }
      await readBecqiStream(response, event => {
        if (event.type === 'delta') updateMessage(assistantId, m => ({ content: m.content + event.text }));
        if (event.type === 'resources') updateMessage(assistantId, { sources: event.sources, topics: event.topics });
        if (event.type === 'done') updateMessage(assistantId, { status: 'complete' });
      });
    } catch (caught) {
      updateMessage(assistantId, { status: abort.signal.aborted ? 'interrupted' : 'failed' });
      if (!abort.signal.aborted) setError(caught instanceof Error ? caught.message : "Becqi couldn't complete that response. Try again.");
    } finally { generating.current = false; controller.current = null; setBusy(false); inputRef.current?.focus(); }
  }
  async function saveReference(key: string, endpoint: string, body: object) {
    if (saving.has(key) || saved.has(key)) return;
    setSaving(s => new Set(s).add(key));
    try { const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); if (!response.ok) throw new Error(); setSaved(s => new Set(s).add(key)); }
    catch { setError('Could not save to Library. Try again.'); }
    finally { setSaving(s => { const next = new Set(s); next.delete(key); return next; }); }
  }
  function clearChat() {
    if (busy || !window.confirm('Clear the Becqi chat for this session?')) return;
    try { setSession(clearBecqiSession(window.sessionStorage, userId)); } catch { setSession(freshSession()); }
    setError(''); setDraft('');
  }
  const prompts = caseContext ? ['What am I missing?', 'Differential?', 'Explain this case', 'Teach me'] : ['Give me a primer on O-RADS MRI', 'Differential for tree-in-bud nodules', 'Bosniak IIF versus III'];
  const lastQuestion = [...(session?.messages ?? [])].reverse().find(m => m.role === 'user')?.content;
  return <section className="card becqi-card" aria-labelledby="becqi-title">
    <div className="card-header"><div className="card-title" id="becqi-title"><Image className="becqi-avatar" src={becqiHead} width={30} height={30} alt="" sizes="30px"/> Becqi</div><div className="panel-actions">
      {onToggleFocus && <button type="button" className="panel-icon-button" onClick={onToggleFocus} aria-label={focused ? 'Restore split view' : 'Focus Becqi'} title={focused ? 'Restore split view' : 'Focus Becqi'} aria-pressed={focused}>{focused ? <Minimize2 size={16}/> : <Maximize2 size={16}/>}</button>}
      <button type="button" className="panel-icon-button" onClick={clearChat} disabled={busy || !session?.messages.length} aria-label="Clear Becqi chat" title="Clear chat"><Trash2 size={15}/></button>
    </div></div>
    <p className="becqi-context">{caseContext ? 'Current case context available' : 'General radiology conversation'}</p>
    <div className="becqi-transcript" ref={scrollRef} tabIndex={0} aria-label="Becqi conversation" onScroll={() => { const el = scrollRef.current; if (el) atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48; }}>
      {!session?.messages.length && <div className="becqi-empty"><p>Ask Becqi anything about radiology or the current case.</p><div className="becqi-prompts">{prompts.map(p => <button className="secondary-button" type="button" key={p} onClick={() => void submit(p)} disabled={!session}>{p}</button>)}</div></div>}
      {session?.messages.map(message => <article className={`becqi-message ${message.role}`} key={message.id}>
        {message.role === 'user' && <span className="becqi-role">You</span>}
        {message.content ? <BecqiMarkdown content={message.content}/> : message.status === 'streaming' ? <p role="status">Thinking…</p> : null}
        {(message.status === 'interrupted' || message.status === 'failed') && <small>Response {message.status === 'failed' ? 'incomplete' : 'stopped'}.</small>}
        {message.topics?.map(topic => <div className="becqi-source" key={topic.topicKey}><strong>{topic.title}</strong><button type="button" className="secondary-button" disabled={saved.has(topic.topicKey) || saving.has(topic.topicKey)} onClick={() => void saveReference(topic.topicKey, '/api/saved-topics', { topicKey: topic.topicKey, source: 'becqi' })}>{saved.has(topic.topicKey) ? 'Saved' : saving.has(topic.topicKey) ? 'Saving…' : 'Save to Library'}</button></div>)}
        {message.sources?.map(source => { const href = source.url && safeLink(source.url); const key = `${source.librarySource}:${source.sourceId}`; return <div className="becqi-source" key={key}><strong>{source.title}</strong>{source.journal && <small>{source.journal}</small>}{source.doi && <small>DOI: {source.doi}</small>}<div>{href && <a href={href} target="_blank" rel="noreferrer">Open</a>}{source.librarySource === 'paper' && source.sourceId && <button type="button" className="secondary-button" disabled={saved.has(key) || saving.has(key)} onClick={() => void saveReference(key, '/api/saved-articles', { sourceType: 'paper', sourceId: source.sourceId })}>{saved.has(key) ? 'Saved' : saving.has(key) ? 'Saving…' : 'Save paper'}</button>}</div></div>; })}
      </article>)}
    </div>
    {error && <div className="becqi-error" role="alert">{error} {lastQuestion && <button type="button" className="secondary-button" disabled={busy} onClick={() => void submit(lastQuestion)}>Retry</button>}</div>}
    {storageWarning && <p className="becqi-context">{storageWarning}</p>}
    <form className="becqi-composer" onSubmit={e => { e.preventDefault(); void submit(); }}>
      <textarea ref={inputRef} aria-label="Ask Becqi" placeholder="Ask Becqi…" value={draft} maxLength={12_000} rows={1} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void submit(); } }}/>
      {busy ? <button type="button" className="composer-action" aria-label="Stop Becqi response" title="Stop response" onClick={() => controller.current?.abort()}><Square size={15} fill="currentColor"/></button> : <button type="submit" className="composer-action" disabled={!session || !draft.trim()} aria-label="Send to Becqi" title="Send"><ArrowUp size={19}/></button>}
    </form>
    <span className="sr-only" role="status">{busy ? 'Becqi is responding.' : 'Becqi is ready.'}</span>
  </section>;
});
