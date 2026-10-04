"use client";
import { useAnalyticsView } from "@/lib/member-analytics/view";
import { AlertTriangle, ClipboardList } from "lucide-react";
import { stripImpressionNumber } from "@/lib/impression";
import { ReviewSkeleton } from "./LoadingSkeleton";

export function ImpressionCard({ impression, loading, onApplyAll, reconciliationAlerts = [], error = "" }: { impression: string[]; loading: boolean; onApplyAll: () => void; reconciliationAlerts?: Array<{ message: string }>; error?: string }) {
  const viewRef = useAnalyticsView("impression_view", impression, !loading && impression.length > 0);
  return (
    <section ref={viewRef} className="card impression-card" aria-busy={loading}>
      <div className="card-header">
        <div className="card-title"><ClipboardList size={17} /> Impression <span className="count-pill">{impression.length}</span></div>
        <button className="primary-button compact" disabled={!impression.length || loading} onClick={onApplyAll}>Apply All</button>
      </div>
      {loading ? <ReviewSkeleton rows={4} /> : error ? <div className="impression-error" role="alert">{error}</div> : <>
        {reconciliationAlerts.length > 0 && <aside className="reconciliation-alert" role="alert"><div><AlertTriangle size={16} /><strong>Reconcile before finalizing</strong></div>{reconciliationAlerts.map((alert, index) => <p key={index}>{alert.message}</p>)}</aside>}
        {impression.length ? <ol className="impression-list content-arrival">{impression.map((item, index) => <li key={index}>{stripImpressionNumber(item)}</li>)}</ol> : <div className="empty-state">No impression generated yet.</div>}
      </>}
    </section>
  );
}
