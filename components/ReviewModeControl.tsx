"use client";

import { useInteractionTracking } from "@/lib/supporting/browser-hooks";
import type { ReviewMode } from "@/lib/types";

export function ReviewModeControl({ value, onChange, compact = false }: { value: ReviewMode; onChange: (value: ReviewMode) => void; compact?: boolean }) {
  const trackInteraction = useInteractionTracking();
  return <div className={`review-mode-control ${compact ? "compact" : ""}`} role="group" aria-label="Review mode" title="Full Review checks Second Look, edits, and impression. Impression Only generates the impression. Changing mode starts a new report.">
    <button type="button" className={value === "full" ? "active" : ""} aria-pressed={value === "full"} aria-description="Checks Second Look, report edits, and impression. Changing mode starts a new report." onClick={() => { if (value !== "full") trackInteraction("mode_full"); onChange("full"); }}>Full Review</button>
    <button type="button" className={value === "impression_only" ? "active" : ""} aria-pressed={value === "impression_only"} aria-description="Generates an impression only. Changing mode starts a new report." onClick={() => { if (value !== "impression_only") trackInteraction("mode_impression"); onChange("impression_only"); }}>Impression Only</button>
  </div>;
}
