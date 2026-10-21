"use client";

import { useInteractionTracking } from "@/lib/supporting/browser-hooks";
import { ThumbsDown, ThumbsUp, CheckCircle2, ChevronDown, ChevronUp, Search } from "lucide-react";
import { useEffect, useId, useState } from "react";
import type { SecondLookFeedbackValue, SecondLookItem } from "@/lib/types";
import { reviewStateMessage, type ReviewState } from '@/lib/ui/review-state';
import { ReviewSkeleton } from "./LoadingSkeleton";

export function SecondLookCard({
  items,
  loading,
  reviewState = 'ready',
  feedback,
  onFeedback,
}: {
  items: SecondLookItem[];
  loading: boolean;
  reviewState?: ReviewState;
  feedback: Record<string, SecondLookFeedbackValue | undefined>;
  onFeedback: (item: SecondLookItem, value: SecondLookFeedbackValue) => void;
}) {
  const trackInteraction = useInteractionTracking();
  const [editingRatings, setEditingRatings] = useState<Set<string>>(() => new Set());
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const detailsId = useId();
  useEffect(() => { setCollapsed(new Set()); }, [items]);
  const allCollapsed = items.length > 0 && items.every(item => collapsed.has(item.id));
  function submit(item: SecondLookItem, value: SecondLookFeedbackValue) {
    onFeedback(item, value);
    setEditingRatings(current => { const next = new Set(current); next.delete(item.feedbackId); return next; });
  }
  return (
    <section className="card" aria-busy={loading} aria-labelledby="second-look-title">
      <div className="card-header">
        <h2 className="card-title" id="second-look-title"><Search size={17} /> Second Look <span className="count-pill">{items.length} prioritized</span></h2>
        {!!items.length && !loading && <button type="button" className="secondary-button compact collapse-all" onClick={() => setCollapsed(allCollapsed ? new Set() : new Set(items.map(item => item.id)))}>{allCollapsed ? 'Expand all' : 'Collapse all'}</button>}
      </div>
      {loading ? <ReviewSkeleton rows={3} /> : items.length ? (
        <div className="stack-list content-arrival">
          {items.map((item, index) => {
            const selected = feedback[item.feedbackId];
            const priorRating = item.utilityState && item.utilityState !== "unrated" ? item.utilityState : undefined;
            const effectiveRating = selected ?? priorRating;
            const editingRating = editingRatings.has(item.feedbackId);
            return (
              <div className="review-row" key={item.id}>
                <div className="number-chip">{index + 1}</div>
                <div className="row-copy">
                  <button type="button" className="second-look-toggle row-title" aria-expanded={!collapsed.has(item.id)} aria-controls={`${detailsId}-${index}`} aria-label={`${collapsed.has(item.id) ? 'Expand' : 'Collapse'} Second Look item: ${item.title}`} onClick={() => setCollapsed(current => { const next = new Set(current); if (next.has(item.id)) next.delete(item.id); else next.add(item.id); return next; })}>{item.title}{collapsed.has(item.id) ? <ChevronDown size={14}/> : <ChevronUp size={14}/>}</button>
                  <div className="row-detail" id={`${detailsId}-${index}`} hidden={collapsed.has(item.id)}>{item.reason}</div>
                </div>
                <div className="row-meta second-look-meta">
                  <div className="second-look-status">
                    <span className={`severity ${item.priority}`}>{item.priority}</span>
                  </div>
                  {priorRating && !editingRating ? <button type="button" className="feedback-recorded" title="Change rating" onClick={() => { trackInteraction("second_look_rating_edit", item.feedbackId); setEditingRatings(current => new Set(current).add(item.feedbackId)); }}>Rated {effectiveRating === "useful" ? "useful" : "not useful"}</button> : <div className="usefulness-controls" role="group" aria-label={`Was this Second Look suggestion useful: ${item.title}`}>
                    <button
                      type="button"
                      className={`feedback-button ${effectiveRating === "useful" ? "selected" : ""}`}
                      aria-pressed={effectiveRating === "useful"}
                      title="Useful"
                      aria-label="Useful"
                      onClick={() => submit(item, "useful")}
                    >
                      <ThumbsUp size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className={`feedback-button ${effectiveRating === "not_useful" ? "selected" : ""}`}
                      aria-pressed={effectiveRating === "not_useful"}
                      title="Not useful"
                      aria-label="Not useful"
                      onClick={() => submit(item, "not_useful")}
                    >
                      <ThumbsDown size={14} aria-hidden="true" />
                    </button>
                  </div>}
                </div>
              </div>
            );
          })}
        </div>
      ) : <div className="empty-state">{reviewState === 'complete' ? <><CheckCircle2 size={16} /> Review complete. No additional targeted checks.</> : reviewStateMessage(reviewState)}</div>}
    </section>
  );
}
