"use client";

import { BecqiPanel } from "@/components/BecqiPanel";
import { useActiveCaseContext } from "@/lib/case-context/use-active-case";
import { trackInteraction } from "@/lib/member-analytics/client";
import { useEffect, useRef, useState } from "react";
import { Header } from "@/components/Header";
import { ReportEditor } from "@/components/ReportEditor";
import { RevisionsPane } from "@/components/RevisionsPane";
import { LearnPane } from "@/components/LearnPane";
import { ImpressionCard } from "@/components/ImpressionCard";
import { ExitImpressionOnlyDialog } from "@/components/ExitImpressionOnlyDialog";
import { stripImpressionNumber } from "@/lib/impression";
import { DEFAULT_TYPOGRAPHY } from "@/lib/types";
import type {
  LearnResponse,
  LearnTopic,
  ImpressionOnlyResponse,
  ReportEdit,
  ReviewOptions,
  ReviewMode,
  ReviewResponse,
  SecondLookFeedbackValue,
  SecondLookItem,
  SuggestedReadingResource,
  ThemeName,
  TypographyPreferences,
} from "@/lib/types";

type Props = {
  userId: string;
  displayName: string;
  initialTheme: ThemeName;
  initialOptions: ReviewOptions;
  initialLearnEnabled: boolean;
  initialReviewMode: ReviewMode;
  initialActiveTab: "revisions" | "learn";
  initialSavedTopics: string[];
  initialSavedArticles: string[];
  initialLearn?: LearnResponse | null;
  initialTypography: TypographyPreferences;
};

export function BecquerelApp({ userId, displayName, initialTheme, initialOptions, initialLearnEnabled, initialReviewMode, initialActiveTab, initialSavedTopics, initialSavedArticles, initialLearn = null, initialTypography }: Props) {
  const [report, setReport] = useState("");
  const [originalReport, setOriginalReport] = useState("");
  const [caseGeneration, setCaseGeneration] = useState(0);
  const [review, setReview] = useState<ReviewResponse | null>(null);
  const [impressionOnly, setImpressionOnly] = useState<ImpressionOnlyResponse | null>(null);
  const [learn, setLearn] = useState<LearnResponse | null>(initialLearn);
  const [reviewing, setReviewing] = useState(false);
  const [learning, setLearning] = useState(false);
  const [activeTab, setActiveTab] = useState<"revisions" | "learn">(initialActiveTab);
  const [theme, setTheme] = useState<ThemeName>(initialTheme);
  const [options, setOptions] = useState<ReviewOptions>(initialOptions);
  const [reviewMode, setReviewModeState] = useState<ReviewMode>(initialReviewMode);
  const [typography, setTypography] = useState<TypographyPreferences>(initialTypography ?? DEFAULT_TYPOGRAPHY);
  const [learnEnabled, setLearnEnabled] = useState(initialLearnEnabled);
  const [reviewError, setReviewError] = useState("");
  const [pendingFeature, setPendingFeature] = useState<"Second Look" | "Edits" | "Learn" | null>(null);
  const [savedTopics, setSavedTopics] = useState<Set<string>>(new Set(initialSavedTopics));
  const [savedArticles, setSavedArticles] = useState<Set<string>>(new Set(initialSavedArticles));
  const [secondLookFeedback, setSecondLookFeedback] = useState<Record<string, SecondLookFeedbackValue | undefined>>({});
  const reviewTrace = useRef<ClientLatencyTrace | null>(null);
  const learnTrace = useRef<ClientLatencyTrace | null>(null);
  const requestGeneration = useRef(0);

  const caseContext = useActiveCaseContext({ report, original: originalReport, review, impressionOnly, reviewMode }, caseGeneration);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    if (!review || !reviewTrace.current) return;
    const trace = reviewTrace.current;
    requestAnimationFrame(() => {
      trace.marks.renderComplete = performance.now() - trace.origin;
      trace.marks.firstUsefulContent = trace.marks.renderComplete;
      publishClientTrace(trace);
      reviewTrace.current = null;
    });
  }, [review]);

  useEffect(() => {
    if (!impressionOnly || !reviewTrace.current) return;
    const trace = reviewTrace.current;
    requestAnimationFrame(() => {
      trace.marks.renderComplete = performance.now() - trace.origin;
      trace.marks.firstUsefulContent = trace.marks.renderComplete;
      publishClientTrace(trace);
      reviewTrace.current = null;
    });
  }, [impressionOnly]);

  useEffect(() => {
    if (!learn || !learnTrace.current) return;
    const trace = learnTrace.current;
    requestAnimationFrame(() => {
      trace.marks.renderComplete = performance.now() - trace.origin;
      trace.marks.firstUsefulContent = trace.marks.renderComplete;
      publishClientTrace(trace);
      learnTrace.current = null;
    });
  }, [learn]);

  async function savePreferences(nextTheme: ThemeName, nextOptions: ReviewOptions, nextTypography: TypographyPreferences, nextReviewMode = reviewMode, nextLearnEnabled = learnEnabled) {
    const response = await fetch("/api/preferences", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme: nextTheme, secondLookEnabled: nextOptions.secondLook, majorEditsOnly: nextOptions.majorEditsOnly, learnEnabled: nextLearnEnabled, reviewMode: nextReviewMode, ...nextTypography }),
    });
    if (!response.ok) throw new Error("Preference save failed");
  }

  function changeTheme(next: ThemeName) {
    const previous = theme;
    setTheme(next);
    void savePreferences(next, options, typography).catch(() => setTheme(previous));
  }

  function changeOptions(next: ReviewOptions) {
    const previous = options;
    setOptions(next);
    void savePreferences(theme, next, typography).catch(() => setOptions(previous));
  }

  function changeLearnEnabled(next: boolean) {
    const previous = learnEnabled;
    setLearnEnabled(next);
    void savePreferences(theme, options, typography, reviewMode, next).catch(() => setLearnEnabled(previous));
  }

  function resetWorkspaceForModeChange() {
    requestGeneration.current++;
    setReport("");
    setOriginalReport("");
    setCaseGeneration(current => current + 1);
    setReview(null);
    setImpressionOnly(null);
    setLearn(null);
    setReviewError("");
    setReviewing(false);
    setLearning(false);
    setActiveTab("revisions");
    setSecondLookFeedback({});
    reviewTrace.current = null;
    learnTrace.current = null;
  }

  function changeReviewMode(next: ReviewMode) {
    if (next === reviewMode) return;
    const previous = reviewMode;
    setReviewModeState(next);
    resetWorkspaceForModeChange();
    void savePreferences(theme, options, typography, next, learnEnabled).catch(() => setReviewModeState(previous));
  }

  function continueFeatureIntent() {
    if (!pendingFeature) return;
    const feature = pendingFeature;
    const nextOptions = {
      ...options,
      ...(feature === "Second Look" ? { secondLook: true } : {}),
      ...(feature === "Edits" ? { majorEditsOnly: true } : {}),
    };
    const nextLearn = feature === "Learn" ? true : learnEnabled;
    setPendingFeature(null);
    setOptions(nextOptions);
    setLearnEnabled(nextLearn);
    setReviewModeState("full");
    resetWorkspaceForModeChange();
    void savePreferences(theme, nextOptions, typography, "full", nextLearn);
  }

  function changeTypography(next: TypographyPreferences) {
    const previous = typography;
    setTypography(next);
    void savePreferences(theme, options, next).catch(() => setTypography(previous));
  }

  function startNewReport() {
    requestGeneration.current++;
    setOriginalReport("");
    setCaseGeneration(current => current + 1);
    setReview(null); setImpressionOnly(null); setLearn(null);
    setReviewing(false); setLearning(false); setReviewError(""); setSecondLookFeedback({});
  }

  function changeReport(next: string) {
    if (report.trim() && !next.trim()) startNewReport();
    setReport(next);
  }

  async function reviewReport() {
    if (report.trim().length < 20 || reviewing) return;

    if (!originalReport) setOriginalReport(report);
    const generation = requestGeneration.current;
    const trace = createClientTrace(reviewMode === "impression_only" ? "impression" : "review");
    reviewTrace.current = trace;
    trace.marks.clientPreprocessingStart = performance.now() - trace.origin;

    setReviewing(true);
    setReviewError("");
    setReview(null);
    setImpressionOnly(null);
    setActiveTab("revisions");
    setLearn(null); // Learn is intentionally lazy and tied to the latest review.

    try {
      trace.marks.requestStart = performance.now() - trace.origin;
      const response = await fetch(reviewMode === "impression_only" ? "/api/impression" : "/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Becquerel-Trace-ID": trace.requestId },
        cache: "no-store",
        body: JSON.stringify(reviewMode === "impression_only" ? { report } : { report, options }),
      });
      trace.marks.firstResponse = performance.now() - trace.origin;
      trace.serverTiming = response.headers.get("server-timing");
      if (!response.ok) throw new Error(reviewMode === "impression_only" ? "Impression generation failed." : "Review failed.");
      const result = await response.json() as ReviewResponse | ImpressionOnlyResponse;
      trace.marks.fullResponse = performance.now() - trace.origin;
      trace.marks.renderBegin = performance.now() - trace.origin;
      if (generation !== requestGeneration.current) return;
      if (reviewMode === "impression_only") setImpressionOnly(result as ImpressionOnlyResponse);
      else { setReview(result as ReviewResponse); setSecondLookFeedback({}); }
    } catch (error) {
      if (generation === requestGeneration.current) setReviewError(error instanceof Error ? error.message : "Review failed.");
    } finally {
      if (generation === requestGeneration.current) setReviewing(false);
    }
  }

  async function loadLearn() {
    const topicKeys = review ? learnTopicKeys(review) : [];
    if (!learnEnabled || !review || learn || learning || topicKeys.length === 0) return;
    const trace = createClientTrace("learn");
    learnTrace.current = trace;
    setLearning(true);
    try {
      trace.marks.requestStart = performance.now() - trace.origin;
      const response = await fetch("/api/learn", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Becquerel-Trace-ID": trace.requestId },
        cache: "no-store",
        body: JSON.stringify({ topicKeys }),
      });
      trace.marks.firstResponse = performance.now() - trace.origin;
      trace.serverTiming = response.headers.get("server-timing");
      if (!response.ok) throw new Error("Learn failed");
      const nextLearn = await response.json() as LearnResponse;
      trace.marks.fullResponse = performance.now() - trace.origin;
      trace.marks.renderBegin = performance.now() - trace.origin;
      setLearn(nextLearn);
    } finally {
      setLearning(false);
    }
  }

  function changeTab(tab: "revisions" | "learn") {
    setActiveTab(tab);
    if (tab === "learn" && reviewMode === "full") void loadLearn();
  }

  function applyEdit(edit: ReportEdit) {
    trackInteraction("edit_apply");
    if (!edit.originalText || edit.originalText.startsWith("Duplicated acquisition")) return;
    setReport((current) => current.includes(edit.originalText)
      ? current.replace(edit.originalText, edit.replacementText)
      : current);
  }

  function applyAll() {
    trackInteraction("impression_apply");
    if (reviewMode === "impression_only") {
      if (impressionOnly?.impression.length) setReport(current => replaceImpression(current, impressionOnly.impression));
      return;
    }
    if (!review) return;
    let next = report;
    for (const edit of review.edits) {
      if (edit.originalText && !edit.originalText.startsWith("Duplicated acquisition") && next.includes(edit.originalText)) {
        next = next.replace(edit.originalText, edit.replacementText);
      }
    }
    if (review.impression.length) next = replaceImpression(next, review.impression);
    setReport(next);
  }

  function clearSession() {
    requestGeneration.current++;
    setReport("");
    setOriginalReport("");
    setCaseGeneration(current => current + 1);
    setReview(null);
    setImpressionOnly(null);
    setLearn(null);
    setReviewError("");
    setActiveTab("revisions");
    setSecondLookFeedback({});
    setReviewing(false);
    setLearning(false);
  }

  function toggleSaveTopic(topic: LearnTopic) {
    const topicKey = topic.topicKey;
    const saving = !savedTopics.has(topicKey);
    setSavedTopics((current) => {
      const next = new Set(current);
      if (next.has(topicKey)) next.delete(topicKey); else next.add(topicKey);
      return next;
    });
    void fetch("/api/saved-topics", {
      method: saving ? "POST" : "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(saving ? { topicKey, title: topic.title, description: topic.imagingPearls[0] ?? topic.associations[0]?.finding ?? "Saved radiology learning topic.", iconKey: null } : { topicKey }),
    }).then((response) => { if (!response.ok) throw new Error("Save failed"); })
      .catch(() => setSavedTopics((current) => { const next = new Set(current); saving ? next.delete(topicKey) : next.add(topicKey); return next; }));
  }

  function toggleSaveArticle(resource: SuggestedReadingResource) {
    const key = `${resource.source}:${resource.id}`;
    const saving = !savedArticles.has(key);
    setSavedArticles((current) => { const next = new Set(current); saving ? next.add(key) : next.delete(key); return next; });
    void fetch("/api/saved-articles", {
      method: saving ? "POST" : "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(saving ? { sourceType: resource.source, sourceId: resource.id, title: resource.title, summary: resource.summary, publicationYear: resource.publicationYear, url: resource.url } : { sourceType: resource.source, sourceId: resource.id }),
    }).then((response) => { if (!response.ok) throw new Error("Save failed"); })
      .catch(() => setSavedArticles((current) => { const next = new Set(current); saving ? next.delete(key) : next.add(key); return next; }));
  }

  function voteSecondLook(item: SecondLookItem, value: SecondLookFeedbackValue) {
    setSecondLookFeedback((current) => ({ ...current, [item.feedbackId]: value }));
    void sendSecondLookFeedback(item, value);
  }

  async function sendSecondLookFeedback(
    item: SecondLookItem,
    feedback: SecondLookFeedbackValue,
  ) {
    try {
      await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          exposureId: item.feedbackId,
          clientEventId: crypto.randomUUID(),
          feedback,
        }),
      });
    } catch {
      // Feedback is best-effort and never interrupts the reporting workflow.
    }
  }

  return (
    <main className="app-shell" data-font-family={typography.fontFamily} data-font-size={typography.fontSize}>
      <Header
        activeTab={activeTab}
        onTabChange={changeTab}
        learnEnabled={learnEnabled}
        displayName={displayName}
        theme={theme}
        onThemeChange={changeTheme}
        options={options}
        onOptionsChange={changeOptions}
        reviewMode={reviewMode}
        onReviewModeChange={changeReviewMode}
        onFeatureIntent={setPendingFeature}
        onLearnEnabledChange={changeLearnEnabled}
        typography={typography}
        onTypographyChange={changeTypography}
        onClear={clearSession}
      />
      <div hidden={!(activeTab === "revisions")} className={`workspace revisions-workspace ${reviewMode === "impression_only" ? "impression-only" : !options.secondLook && !options.majorEditsOnly ? "impression-focused" : ""}`}>
        <ReportEditor value={report} onChange={changeReport} onNewReport={startNewReport} onReview={reviewReport} onRemove={clearSession} reviewing={reviewing} reviewed={Boolean(review || impressionOnly)} reviewMode={reviewMode} onReviewModeChange={changeReviewMode} />
        {reviewMode === "full" && <RevisionsPane review={review} options={options} loading={reviewing} onApplyEdit={applyEdit} onApplyAll={applyAll} secondLookFeedback={secondLookFeedback} onSecondLookFeedback={voteSecondLook} />}
        <section className="impression-column results-column has-becqi">
          <ImpressionCard impression={(reviewMode === "full" ? review : impressionOnly)?.impression ?? []} reconciliationAlerts={reviewMode === "impression_only" ? impressionOnly?.reconciliationAlerts ?? [] : []} loading={reviewing} error={reviewError} onApplyAll={applyAll}/>
          <BecqiPanel reviewMode={reviewMode} caseContext={caseContext} userId={userId}/>
        </section>
      </div>
      {activeTab === "learn" && <div className="workspace learn-workspace"><section className="results-pane learn-results"><LearnPane learn={learn} loading={learning} hasReview={Boolean(review) || Boolean(learn)} hasTopics={Boolean(review && learnTopicKeys(review).length) || Boolean(learn?.topics.length)} savedTopics={savedTopics} savedArticles={savedArticles} onToggleTopic={toggleSaveTopic} onToggleArticle={toggleSaveArticle}/></section></div>}
      {pendingFeature && <ExitImpressionOnlyDialog feature={pendingFeature} onCancel={() => setPendingFeature(null)} onContinue={continueFeatureIntent} />}
    </main>
  );
}

type ClientLatencyTrace = {
  requestId: string;
  kind: "review" | "impression" | "learn";
  origin: number;
  marks: Record<string, number>;
  serverTiming: string | null;
};

function createClientTrace(kind: ClientLatencyTrace["kind"]): ClientLatencyTrace {
  return {
    requestId: `BECQUEREL-LATENCY-${crypto.getRandomValues(new Uint8Array(3)).reduce((value, byte) => value + byte.toString(16).padStart(2, "0"), "").toUpperCase()}`,
    kind,
    origin: performance.now(),
    marks: { clickOrLoadStart: 0 },
    serverTiming: null,
  };
}

function publishClientTrace(trace: ClientLatencyTrace) {
  if (process.env.NODE_ENV === "production") return;
  type TraceEntry = Omit<ClientLatencyTrace, "origin">;
  const target = window as typeof window & { __BECQUEREL_LATENCY_TRACES__?: TraceEntry[]; __RAID_LATENCY_TRACES__?: TraceEntry[] };
  const traces = target.__BECQUEREL_LATENCY_TRACES__ ?? target.__RAID_LATENCY_TRACES__ ?? [];
  target.__BECQUEREL_LATENCY_TRACES__ = traces;
  target.__RAID_LATENCY_TRACES__ = traces;
  traces.push({ requestId: trace.requestId, kind: trace.kind, marks: trace.marks, serverTiming: trace.serverTiming });
  console.info(`[Becquerel latency] ${JSON.stringify(traces.at(-1))}`);
}

function replaceImpression(report: string, impression: string[]) {
  const block = impression.map((item, index) => `${index + 1}. ${stripImpressionNumber(item)}`).join("\n");
  const match = report.match(/(^|\n)\s*IMPRESSION\s*:\s*[\s\S]*$/i);
  if (!match || match.index === undefined) return `${report.trimEnd()}\n\nIMPRESSION:\n${block}`;
  const prefix = report.slice(0, match.index + (match[1]?.length ?? 0));
  return `${prefix}IMPRESSION:\n${block}`;
}

function learnTopicKeys(review: ReviewResponse) {
  const keys = review.learnTopics.length
    ? review.learnTopics.map(topic => topic.topicKey)
    : review.secondLook.map(item => item.findingKey);
  return [...new Set(keys.filter(Boolean))].slice(0, 4);
}
