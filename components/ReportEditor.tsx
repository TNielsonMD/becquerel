"use client";

import { Loader2, Sparkles, Trash2 } from "lucide-react";
import { useRef } from "react";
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
  return (
    <section className="report-pane">
      <div className="report-pane-title"><span>Original Report</span><ReviewModeControl value={reviewMode} onChange={onReviewModeChange} compact /></div>
        <textarea
          ref={editorRef}
          className="report-editor"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onPaste={(event) => {
            const editor = event.currentTarget;
            if (!value.trim() || (editor.selectionStart === 0 && editor.selectionEnd === value.length)) onNewReport?.();
          }}
          spellCheck={false}
          placeholder="Paste radiology report…"
          aria-label="Radiology report"
        />
        <div className="report-footer">
          <div className="report-actions">
            <button className={`primary-button review-button contextual-action ${reviewed ? "clear-state" : ""}`} disabled={reviewing || (!reviewed && value.trim().length < 20)} onClick={() => reviewed ? (onRemove(), editorRef.current?.focus()) : onReview()}>
              <span className="contextual-action-content">
                {reviewing ? <><Loader2 size={16} className="spin" /> Reviewing…</> : reviewed ? <><Trash2 size={16} /> Clear</> : <><Sparkles size={16} /> Review</>}
              </span>
            </button>
          </div>
        </div>
    </section>
  );
}
