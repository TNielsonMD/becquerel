"use client";

import { Check, Copy, ClipboardPaste, Loader2, Sparkles, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ReviewModeControl } from "./ReviewModeControl";
import type { ReviewMode } from "@/lib/types";
import { copyCurrentReport } from '@/lib/ui/copy-report';

type Props = {
  value: string;
  onChange: (value: string) => void;
  onNewReport?: () => void;
  onReview: () => void;
  onRemove: () => void;
  reviewing: boolean;
  reviewed: boolean;
  reviewMode: ReviewMode;
  onReviewModeChange: (mode: ReviewMode) => void;
};

export function ReportEditor({ value, onChange, onNewReport, onReview, onRemove, reviewing, reviewed, reviewMode, onReviewModeChange }: Props) {
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const [clipboardMessage, setClipboardMessage] = useState("");
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  useEffect(() => { setCopyStatus('idle'); }, [value]);
  useEffect(() => { if (copyStatus === 'copied') { const timer = setTimeout(() => setCopyStatus('idle'), 1800); return () => clearTimeout(timer); } }, [copyStatus]);
  const pastePending = useRef(false);
  const editorChange = useRef(0);
  const currentContext = useRef({ value, reviewed, reviewing, reviewMode });
  currentContext.current = { value, reviewed, reviewing, reviewMode };
  const action = reviewed ? "clear" : value.trim() ? "review" : "paste";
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

  function primaryAction() {
    if (action === "paste") void pasteReport();
    else if (action === "clear") {
      editorChange.current++;
      setClipboardMessage("");
      onRemove();
      editorRef.current?.focus();
    } else onReview();
  }
  return (
    <section className="report-pane">
      <div className="report-pane-title"><span>Original Report</span><ReviewModeControl value={reviewMode} onChange={onReviewModeChange} compact /></div>
        <textarea
          ref={editorRef}
          className="report-editor"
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
          <span className="clipboard-status" role="status" aria-live="polite" aria-atomic="true">{copyStatus === 'failed' ? "Couldn't copy report" : copyStatus === 'copied' ? 'Report copied' : action === "paste" ? clipboardMessage : ""}</span>
          <div className="report-actions">
            <button type="button" className={`primary-button review-button contextual-action ${action === "clear" ? "clear-state" : ""}`} disabled={reviewing || (action === "review" && value.trim().length < 20)} onClick={primaryAction}>
              <span className="contextual-action-content">
                {reviewing ? <><Loader2 size={16} className="spin" aria-hidden="true" /> Reviewing…</> : action === "clear" ? <><Trash2 size={16} aria-hidden="true" /> Clear</> : action === "paste" ? <><ClipboardPaste size={16} aria-hidden="true" /> Paste</> : <><Sparkles size={16} aria-hidden="true" /> Review</>}
              </span>
            </button>
          </div>
        </div>
    </section>
  );
}
