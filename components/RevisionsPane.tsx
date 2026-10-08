"use client";

import type { ReportEdit, ReviewOptions, ReviewResponse, SecondLookFeedbackValue, SecondLookItem } from "@/lib/types";
import { SecondLookCard } from "./SecondLookCard";
import { EditsCard } from "./EditsCard";
import type { ReviewState } from '@/lib/ui/review-state';

export function RevisionsPane({ review, report, reviewState, appliedEdits, options, loading, onApplyEdit, onApplyAll, secondLookFeedback, onSecondLookFeedback }: {
  review: ReviewResponse | null;
  report: string;
  appliedEdits: string[];
  reviewState: ReviewState;
  options: ReviewOptions;
  loading: boolean;
  onApplyEdit: (edit: ReportEdit) => void;
  onApplyAll: () => void;
  secondLookFeedback: Record<string, SecondLookFeedbackValue | undefined>;
  onSecondLookFeedback: (item: SecondLookItem, value: SecondLookFeedbackValue) => void;
}) {
  return (
    <>
      {(options.secondLook || options.majorEditsOnly) && <section id="review-suggestions" className="revisions-middle results-column">
        <div className="right-stack">
          {options.secondLook && <SecondLookCard
            items={review?.secondLook ?? []}
            reviewState={reviewState}
            loading={loading}
            feedback={secondLookFeedback}
            onFeedback={onSecondLookFeedback}
          />}
          {options.majorEditsOnly && <EditsCard edits={review?.edits ?? []} report={report} appliedEdits={appliedEdits} reviewState={reviewState} loading={loading} onApply={onApplyEdit} />}
        </div>
      </section>}
    </>
  );
}
