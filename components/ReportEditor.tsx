"use client";

import { ClipboardPaste, Loader2, Sparkles, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { ReviewModeControl } from "./ReviewModeControl";
import type { ReviewMode } from "@/lib/types";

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
  const pastePending = useRef(false);
  const editorChange = useRef(0);
  const currentContext = useRef({ value, reviewed, reviewing, reviewMode });
  currentContext.current = { value, reviewed, reviewing, reviewMode };
  const action = reviewed ? "clear" : value.trim() ? "review" : "paste";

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
          <span className="clipboard-status" role="status" aria-live="polite" aria-atomic="true">{action === "paste" ? clipboardMessage : ""}</span>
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
