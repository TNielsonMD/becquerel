"use client";

import { useAnalyticsView } from "@/lib/member-analytics/view";
import { FilePenLine } from "lucide-react";
import type { ReportEdit } from "@/lib/types";
import { ReviewSkeleton } from "./LoadingSkeleton";
import { reviewStateMessage, type ReviewState } from '@/lib/ui/review-state';
import { editNeedsResolution } from '@/lib/ui/report-application';

export function EditsCard({ edits, report, appliedEdits = [], reviewState = 'ready', loading, onApply }: { edits: ReportEdit[]; report?: string; appliedEdits?: string[]; reviewState?: ReviewState; loading: boolean; onApply: (edit: ReportEdit) => void }) {
  const viewRef = useAnalyticsView("edits_view", edits, !loading && edits.length > 0);
  return (
    <section ref={viewRef} className="card edits-card" aria-busy={loading} aria-labelledby="edits-title">
      <div className="card-header">
        <h2 className="card-title" id="edits-title"><FilePenLine size={17} /> Edits <span className="count-pill">{edits.length} {edits.length === 1 ? "edit" : "edits"}</span></h2>
      </div>
      {loading ? <ReviewSkeleton rows={3} /> : edits.length ? (
        <div className="edit-list content-arrival">
          {edits.map((edit, index) => (
            <details className="edit-row" key={edit.id} open>
              <summary>
                <span className="number-chip">{index + 1}</span>
                <span className="edit-summary-text"><strong>{editIssueTitle(edit)}</strong><small>{edit.section} · {prettyCategory(edit.category)}</small></span>
                <span className={`severity ${edit.severity}`}>{edit.severity}</span>
                <button className="secondary-button" disabled={appliedEdits.includes(edit.id) || report !== undefined && (!edit.originalText || !report.includes(edit.originalText))} onClick={(event) => { event.preventDefault(); onApply(edit); }}>{appliedEdits.includes(edit.id) ? 'Applied' : editNeedsResolution(edit) ? 'Resolve' : 'Add Edit'}</button>
              </summary>
              <div className="edit-detail">
                <div><label>Suggested</label><p>{edit.replacementText || "Remove from report"}</p></div>
                <div className="why-box"><label>What changed and why</label><p>{edit.why}</p><span className="confidence-label">{prettyConfidence(edit.confidence)}</span></div>
              </div>
            </details>
          ))}
        </div>
      ) : <div className="empty-state">{reviewState === 'complete' ? 'Review complete. No meaningful report edits identified.' : reviewStateMessage(reviewState)}</div>}
    </section>
  );
}

function prettyCategory(value: string) { return value.replaceAll("_", " ").replace(/\b\w/g, (m) => m.toUpperCase()); }
function prettyConfidence(value: string) { return value.replaceAll("_", " ").replace(/\b\w/g, (m) => m.toUpperCase()); }

function editIssueTitle(edit: ReportEdit) {
  const reason = edit.why.trim().split(/(?<=[.!?])\s/)[0];
  if (reason) return reason.length > 120 ? `${reason.slice(0, 117).replace(/\s+\S*$/, '')}…` : reason;
  return `${prettyCategory(edit.category)}: ${edit.originalText.slice(0, 70) || edit.section}`;
}
