"use client";

import { Check, Copy, ClipboardPaste, Loader2, Sparkles, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { reviewStateMessage, type ReviewState } from '@/lib/ui/review-state';
import { ReviewModeControl } from "./ReviewModeControl";
import type { ReviewMode } from "@/lib/types";
import { copyCurrentReport } from '@/lib/ui/copy-report';

type Props = {
  value: string;
  submittedReport?: string;
  firstUseGuide?: boolean; onDismissGuide?: () => void;
  onChange: (value: string) => void;
  onNewReport?: () => void;
  onReview: () => void;
  onRemove: () => void;
  reviewing: boolean;
  reviewed: boolean;
  reviewState?: ReviewState;
  applicationMessage?: string; canUndo?: boolean; onUndo?: () => void;
  reviewMode: ReviewMode;
  onReviewModeChange: (mode: ReviewMode) => void;
};

export function ReportEditor({ value, submittedReport, firstUseGuide, onDismissGuide, onChange, onNewReport, onReview, onRemove, reviewing, reviewed, reviewState = 'ready', applicationMessage, canUndo, onUndo, reviewMode, onReviewModeChange }: Props) {
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const [clipboardMessage, setClipboardMessage] = useState("");
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  useEffect(() => { setCopyStatus('idle'); }, [value]);
  useEffect(() => { if (copyStatus === 'copied') { const timer = setTimeout(() => setCopyStatus('idle'), 1800); return () => clearTimeout(timer); } }, [copyStatus]);
  const [reviewSeconds, setReviewSeconds] = useState(0);
  useEffect(() => {
    setReviewSeconds(0);
    if (!reviewing) return;
    const startedAt = performance.now();
    const timer = setInterval(() => setReviewSeconds(Math.floor((performance.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [reviewing]);
  const pastePending = useRef(false);
  const editorChange = useRef(0);
  const currentContext = useRef({ value, reviewed, reviewing, reviewMode });
  currentContext.current = { value, reviewed, reviewing, reviewMode };
  async function copyReport() {
    const text = currentContext.current.value;
    if (!text.trim()) return;
    const result = await copyCurrentReport(text, navigator.clipboard);
    if (currentContext.current.value === text && result !== 'empty') setCopyStatus(result);
  }

  function changeReport(next: string) {
    editorChange.current++;
    setClipboardMessage("");
    onChange(next);
  }

  async function pasteReport() {
    if (pastePending.current) return;
    pastePending.current = true;
    setClipboardMessage("");
    const change = editorChange.current;
    const mode = reviewMode;
    const canApply = () => editorRef.current !== null && editorChange.current === change
      && !currentContext.current.value.trim() && !currentContext.current.reviewed
      && !currentContext.current.reviewing && currentContext.current.reviewMode === mode;
    try {
      // Read only from this explicit button click; never on mount or editor focus.
      const text = await navigator.clipboard.readText();
      if (!canApply()) return;
      if (text.trim()) {
        onNewReport?.();
        changeReport(text);
      }
      else setClipboardMessage("No text found on the clipboard.");
      editorRef.current?.focus();
    } catch {
      if (!canApply()) return;
      setClipboardMessage("Unable to read the clipboard. Paste into the report field manually.");
      editorRef.current?.focus();
    } finally {
      pastePending.current = false;
    }
  }

  return (
    <section id="working-report" className="report-pane" aria-labelledby="working-report-title">
      <div className="report-pane-title"><h2 id="working-report-title">Working report</h2><ReviewModeControl value={reviewMode} onChange={onReviewModeChange} compact /></div>
        {firstUseGuide && <aside className="review-guide"><p>Paste a report → Review → resolve uncertain suggestions against the images → apply confirmed changes. Review the final wording before copying.</p><button type="button" className="secondary-button" onClick={onDismissGuide} aria-label="Dismiss review guidance">Dismiss</button></aside>}
        <div className="report-state">
          <span role="status">{reviewing && reviewSeconds >= 30 ? "Review is taking longer than usual. Still waiting for the review service; you can keep this workspace open or clear the report to stop using this request." : reviewStateMessage(reviewState)}</span>
          {reviewing && <span className="review-elapsed" role="timer" aria-live="off">working for {reviewSeconds} {reviewSeconds === 1 ? 'second' : 'seconds'}</span>}
        </div>
        {applicationMessage && <div className="application-status"><span role="status">{applicationMessage}</span>{canUndo && <button className="secondary-button" type="button" onClick={onUndo}>Undo</button>}</div>}
        {submittedReport && <details className="submitted-report"><summary>View last submitted report</summary><pre>{submittedReport}</pre></details>}
        <textarea
          ref={editorRef}
          className={`report-editor ${applicationMessage ? "report-applied" : ""}`}
          value={value}
          onChange={(e) => changeReport(e.target.value)}
          onPaste={(event) => {
            const editor = event.currentTarget;
            if (!value.trim() || (editor.selectionStart === 0 && editor.selectionEnd === value.length)) onNewReport?.();
          }}
          spellCheck={false}
          placeholder="Paste radiology report…"
          aria-label="Radiology report"
        />
        <div className="report-footer">
          <button type="button" className="secondary-button report-copy" disabled={!value.trim()} aria-label="Copy current report" onClick={() => void copyReport()}>{copyStatus === 'copied' ? <Check size={15}/> : <Copy size={15}/>} {copyStatus === 'copied' ? 'Copied' : 'Copy'}</button>
          <span className="clipboard-status" role="status" aria-live="polite" aria-atomic="true">{copyStatus === 'failed' ? "Couldn't copy report" : copyStatus === 'copied' ? 'Report copied' : clipboardMessage}</span>
          <div className="report-actions">
            <button type="button" className="secondary-button" disabled={Boolean(value.trim()) || reviewing} onClick={() => void pasteReport()}><ClipboardPaste size={16} aria-hidden="true" /> Paste</button>
            <button type="button" className="secondary-button" disabled={!value.trim()} onClick={() => { editorChange.current++; setClipboardMessage(""); onRemove(); editorRef.current?.focus(); }}><Trash2 size={16} aria-hidden="true" /> Clear</button>
            <button type="button" className="primary-button review-button" disabled={reviewing || value.trim().length < 20} onClick={onReview}>
              {reviewing ? <><Loader2 size={16} className="spin" aria-hidden="true" /> Reviewing…</> : <><Sparkles size={16} aria-hidden="true" /> Review</>}
            </button>
          </div>
        </div>
    </section>
  );
}
