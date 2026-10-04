"use client";

import { useAnalyticsView } from "@/lib/member-analytics/view";
import { FilePenLine } from "lucide-react";
import type { ReportEdit } from "@/lib/types";
import { ReviewSkeleton } from "./LoadingSkeleton";

export function EditsCard({ edits, loading, onApply }: { edits: ReportEdit[]; loading: boolean; onApply: (edit: ReportEdit) => void }) {
  const viewRef = useAnalyticsView("edits_view", edits, !loading && edits.length > 0);
  return (
    <section ref={viewRef} className="card edits-card" aria-busy={loading}>
      <div className="card-header">
        <div className="card-title"><FilePenLine size={17} /> Edits <span className="count-pill">{edits.length} edits</span></div>
      </div>
      {loading ? <ReviewSkeleton rows={3} /> : edits.length ? (
        <div className="edit-list content-arrival">
          {edits.map((edit, index) => (
            <details className="edit-row" key={edit.id} open>
              <summary>
                <span className="number-chip">{index + 1}</span>
                <span className="edit-summary-text"><strong>{edit.section}</strong><small>{prettyCategory(edit.category)}</small></span>
                <span className={`severity ${edit.severity}`}>{edit.severity}</span>
                <button className="secondary-button" onClick={(event) => { event.preventDefault(); onApply(edit); }}>Add Edit</button>
              </summary>
              <div className="edit-detail">
                <div><label>Suggested</label><p>{edit.replacementText || "Remove from report"}</p></div>
                <div className="why-box"><label>What changed and why</label><p>{edit.why}</p><span className="confidence-label">{prettyConfidence(edit.confidence)}</span></div>
              </div>
            </details>
          ))}
        </div>
      ) : <div className="empty-state">No meaningful report edits identified.</div>}
    </section>
  );
}

function prettyCategory(value: string) { return value.replaceAll("_", " ").replace(/\b\w/g, (m) => m.toUpperCase()); }
function prettyConfidence(value: string) { return value.replaceAll("_", " ").replace(/\b\w/g, (m) => m.toUpperCase()); }
