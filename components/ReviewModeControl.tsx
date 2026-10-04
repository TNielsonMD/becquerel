"use client";

import { trackInteraction } from "@/lib/member-analytics/client";
import type { ReviewMode } from "@/lib/types";

export function ReviewModeControl({ value, onChange, compact = false }: { value: ReviewMode; onChange: (value: ReviewMode) => void; compact?: boolean }) {
  return <div className={`review-mode-control ${compact ? "compact" : ""}`} role="group" aria-label="Review mode">
    <button type="button" className={value === "full" ? "active" : ""} aria-pressed={value === "full"} onClick={() => { if (value !== "full") trackInteraction("mode_full"); onChange("full"); }}>Full Review</button>
    <button type="button" className={value === "impression_only" ? "active" : ""} aria-pressed={value === "impression_only"} onClick={() => { if (value !== "impression_only") trackInteraction("mode_impression"); onChange("impression_only"); }}>Impression Only</button>
  </div>;
}
