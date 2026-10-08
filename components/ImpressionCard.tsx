"use client";
import { useAnalyticsView } from "@/lib/member-analytics/view";
import { AlertTriangle, ClipboardList, ChevronDown, ChevronUp, Maximize2, Minimize2 } from "lucide-react";
import type { ImpressionPresentation } from '@/lib/ui/right-column';
import { stripImpressionNumber } from "@/lib/impression";
import { reviewStateMessage, type ReviewState } from '@/lib/ui/review-state';
import { ReviewSkeleton } from "./LoadingSkeleton";

export function ImpressionCard({ impression, applied = false, reviewState = 'ready', loading, onApplyAll, reconciliationAlerts = [], error = "", presentation = 'compact', onPresentationChange }: { impression: string[]; applied?: boolean; reviewState?: ReviewState; loading: boolean; onApplyAll: () => void; reconciliationAlerts?: Array<{ message: string }>; error?: string; presentation?: ImpressionPresentation; onPresentationChange?: (value: ImpressionPresentation) => void }) {
  const viewRef = useAnalyticsView("impression_view", impression, !loading && impression.length > 0);
  return (
    <section ref={viewRef} className="card impression-card" aria-busy={loading} aria-labelledby="impression-title">
      <div className="card-header">
        <h2 className="card-title" id="impression-title"><ClipboardList size={17} /> Impression <span className="count-pill">{impression.length}</span></h2>
        <div className="panel-actions">
          <button className="primary-button compact" disabled={!impression.length || loading || applied} onClick={presentation === "collapsed" ? () => onPresentationChange?.("compact") : onApplyAll}>{applied ? 'Applied' : presentation === "collapsed" ? 'Inspect impression' : 'Apply impression'}</button>
          {onPresentationChange && <>
            {presentation !== 'collapsed' && <button type="button" className="panel-icon-button" aria-label={presentation === 'expanded' ? 'Compact Impression' : 'Expand Impression'} title={presentation === 'expanded' ? 'Compact Impression' : 'Expand Impression'} onClick={() => onPresentationChange(presentation === 'expanded' ? 'compact' : 'expanded')}>{presentation === 'expanded' ? <Minimize2 size={15}/> : <Maximize2 size={15}/>}</button>}
            <button type="button" className="panel-icon-button" aria-label={presentation === 'collapsed' ? 'Show Impression' : 'Collapse Impression'} title={presentation === 'collapsed' ? 'Show Impression' : 'Collapse Impression'} aria-expanded={presentation !== 'collapsed'} aria-controls="impression-content" onClick={() => onPresentationChange(presentation === 'collapsed' ? 'compact' : 'collapsed')}>{presentation === 'collapsed' ? <ChevronDown size={16}/> : <ChevronUp size={16}/>}</button>
          </>}
        </div>
      </div>
      <div className="impression-content" id="impression-content" hidden={presentation === 'collapsed'}>
      {loading ? <ReviewSkeleton rows={4} /> : error ? <div className="impression-error" role="alert">{error}</div> : <>
        {reconciliationAlerts.length > 0 && <aside className="reconciliation-alert" role="alert"><div><AlertTriangle size={16} /><strong>Reconcile before finalizing</strong></div>{reconciliationAlerts.map((alert, index) => <p key={index}>{alert.message}</p>)}</aside>}
        {impression.length ? <ol className="impression-list content-arrival">{impression.map((item, index) => <li key={index}>{stripImpressionNumber(item)}</li>)}</ol> : <div className="empty-state">{reviewStateMessage(reviewState)}</div>}
      </>}
      </div>
    </section>
  );
}
