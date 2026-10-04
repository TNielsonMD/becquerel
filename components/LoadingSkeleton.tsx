type LinesProps = {
  lines?: Array<"short" | "medium" | "long">;
  className?: string;
};

export function SkeletonLines({ lines = ["medium", "long"], className = "" }: LinesProps) {
  return <div className={`skeleton-lines ${className}`.trim()} aria-hidden="true">
    {lines.map((width, index) => <span className={`skeleton-block ${width}`} key={`${width}-${index}`} />)}
  </div>;
}

export function ReviewSkeleton({ rows = 3 }: { rows?: number }) {
  return <div className="stack-list skeleton-review-list" aria-hidden="true">
    {Array.from({ length: rows }, (_, index) => <div className="skeleton-review-row" key={index}>
      <span className="skeleton-block skeleton-chip" />
      <SkeletonLines lines={index % 2 ? ["medium", "long"] : ["short", "long"]} />
    </div>)}
  </div>;
}

export function LearnLoadingSkeleton() {
  return <div className="learn-columns learn-skeleton" role="status" aria-live="polite" aria-label="Loading learning content">
    <span className="sr-only">Loading learning content.</span>
    <div className="learn-column learn-column-left" aria-hidden="true">
      <SkeletonCard variant="topics" />
      <SkeletonCard variant="reading" />
    </div>
    <div className="learn-column learn-column-right" aria-hidden="true">
      <SkeletonCard variant="associations" />
      <SkeletonCard variant="pearl" />
    </div>
  </div>;
}

function SkeletonCard({ variant }: { variant: "topics" | "reading" | "associations" | "pearl" }) {
  const rows = variant === "reading" ? 3 : variant === "topics" ? 2 : 1;
  return <section className={`learn-card skeleton-learn-card skeleton-${variant}`}>
    <div className="learn-section-header"><SkeletonLines lines={["short", "medium"]} /></div>
    <div className="skeleton-learn-body">
      {Array.from({ length: rows }, (_, index) => variant === "reading"
        ? <div className="skeleton-article" key={index}>
            <span className="skeleton-block skeleton-source" />
            <SkeletonLines lines={[index % 2 ? "medium" : "long", "short", "medium"]} />
          </div>
        : <div className="skeleton-learn-row" key={index}>
            <span className="skeleton-block skeleton-chip" />
            <SkeletonLines lines={[index % 2 ? "medium" : "long", "medium"]} />
          </div>)}
    </div>
  </section>;
}
