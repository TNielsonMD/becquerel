"use client";

import { trackInteraction } from "@/lib/member-analytics/client";
import { ArrowDown, ArrowUp, CheckCircle2, Search } from "lucide-react";
import { useState } from "react";
import type { SecondLookFeedbackValue, SecondLookItem } from "@/lib/types";
import { ReviewSkeleton } from "./LoadingSkeleton";

export function SecondLookCard({
  items,
  loading,
  feedback,
  onFeedback,
}: {
  items: SecondLookItem[];
  loading: boolean;
  feedback: Record<string, SecondLookFeedbackValue | undefined>;
  onFeedback: (item: SecondLookItem, value: SecondLookFeedbackValue) => void;
}) {
  const [editingRatings, setEditingRatings] = useState<Set<string>>(() => new Set());
  function submit(item: SecondLookItem, value: SecondLookFeedbackValue) {
    onFeedback(item, value);
    setEditingRatings(current => { const next = new Set(current); next.delete(item.feedbackId); return next; });
  }
  return (
    <section className="card" aria-busy={loading}>
      <div className="card-header">
        <div className="card-title"><Search size={17} /> Second Look <span className="count-pill">{items.length} prioritized</span></div>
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
                  <div className="row-title">{item.title}</div>
                  <div className="row-detail">{item.reason}</div>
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
                      onClick={() => submit(item, "useful")}
                    >
                      <ArrowUp size={13} />
                      <span>Useful</span>
                    </button>
                    <button
                      type="button"
                      className={`feedback-button ${effectiveRating === "not_useful" ? "selected" : ""}`}
                      aria-pressed={effectiveRating === "not_useful"}
                      title="Not useful"
                      onClick={() => submit(item, "not_useful")}
                    >
                      <ArrowDown size={13} />
                      <span>Not useful</span>
                    </button>
                  </div>}
                </div>
              </div>
            );
          })}
        </div>
      ) : <div className="empty-state"><CheckCircle2 size={16} /> No additional targeted checks.</div>}
    </section>
  );
}
