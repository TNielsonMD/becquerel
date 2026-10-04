"use client";

import type { ReportEdit, ReviewOptions, ReviewResponse, SecondLookFeedbackValue, SecondLookItem } from "@/lib/types";
import { SecondLookCard } from "./SecondLookCard";
import { EditsCard } from "./EditsCard";
import { ImpressionCard } from "./ImpressionCard";

export function RevisionsPane({ review, options, loading, onApplyEdit, onApplyAll, secondLookFeedback, onSecondLookFeedback }: {
  review: ReviewResponse | null;
  options: ReviewOptions;
  loading: boolean;
  onApplyEdit: (edit: ReportEdit) => void;
  onApplyAll: () => void;
  secondLookFeedback: Record<string, SecondLookFeedbackValue | undefined>;
  onSecondLookFeedback: (item: SecondLookItem, value: SecondLookFeedbackValue) => void;
}) {
  return (
    <>
      {(options.secondLook || options.majorEditsOnly) && <section className="revisions-middle results-column">
        <div className="right-stack">
          {options.secondLook && <SecondLookCard
            items={review?.secondLook ?? []}
            loading={loading}
            feedback={secondLookFeedback}
            onFeedback={onSecondLookFeedback}
          />}
          {options.majorEditsOnly && <EditsCard edits={review?.edits ?? []} loading={loading} onApply={onApplyEdit} />}
        </div>
      </section>}
      <section className="impression-column results-column">
        <ImpressionCard impression={review?.impression ?? []} loading={loading} onApplyAll={onApplyAll} />
      </section>
    </>
  );
}
