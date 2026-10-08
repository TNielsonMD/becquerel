"use client";

import { RevisionsRightColumn } from "@/components/RevisionsRightColumn";
import { useActiveCaseContext } from "@/lib/case-context/use-active-case";
import { trackInteraction } from "@/lib/member-analytics/client";
import { useEffect, useRef, useState } from "react";
import { Header } from "@/components/Header";
import { ReportEditor } from "@/components/ReportEditor";
import { RevisionsPane } from "@/components/RevisionsPane";
import { LearnPane } from "@/components/LearnPane";
import { ExitImpressionOnlyDialog } from "@/components/ExitImpressionOnlyDialog";
import { useWorkspaceMemory } from './WorkspaceMemory';
import type { ActiveCaseContext } from '@/lib/case-context/types';
import { ResolveReportDialog } from "@/components/ResolveReportDialog";
import { applyReportEdit, editNeedsResolution, hasAdvisoryLanguage } from '@/lib/ui/report-application';
import { reviewStateFor } from '@/lib/ui/review-state';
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

type AppliedChange = { before: string; after: string; label: string; editId?: string; impression?: boolean };
type WorkspaceSnapshot = { guideDismissed?: boolean; undo?: AppliedChange[]; appliedEdits?: string[]; impressionApplied?: boolean; report: string; originalReport: string; analyzedReport: string; caseGeneration: number; review: ReviewResponse | null; impressionOnly: ImpressionOnlyResponse | null; learn: LearnResponse | null; activeTab: 'revisions' | 'learn'; reviewMode: ReviewMode; secondLookFeedback: Record<string, SecondLookFeedbackValue | undefined>; caseContext: ActiveCaseContext | null; reviewError: string; };

export function BecquerelApp({ userId, displayName, initialTheme, initialOptions, initialLearnEnabled, initialReviewMode, initialActiveTab, initialSavedTopics, initialSavedArticles, initialLearn = null, initialTypography }: Props) {
  const memory = useWorkspaceMemory();
  const [restored] = useState(() => memory?.read<WorkspaceSnapshot>(userId, 'workspace'));
  const compatible = restored?.reviewMode === initialReviewMode;
  const [report, setReport] = useState(restored?.report ?? "");
  const [originalReport, setOriginalReport] = useState(restored?.originalReport ?? "");
  const [analyzedReport, setAnalyzedReport] = useState(restored?.analyzedReport ?? '');
  const [caseGeneration, setCaseGeneration] = useState(restored?.caseGeneration ?? 0);
  const [review, setReview] = useState<ReviewResponse | null>(compatible ? restored?.review ?? null : null);
  const [impressionOnly, setImpressionOnly] = useState<ImpressionOnlyResponse | null>(compatible ? restored?.impressionOnly ?? null : null);
  const [learn, setLearn] = useState<LearnResponse | null>(initialLearn ?? (compatible ? restored?.learn ?? null : null));
  const [reviewing, setReviewing] = useState(false);
  const [learning, setLearning] = useState(false);
  const [activeTab, setActiveTab] = useState<"revisions" | "learn">(initialReviewMode === "full" && initialLearnEnabled ? (initialActiveTab === "learn" ? "learn" : restored?.activeTab ?? initialActiveTab) : "revisions");
  const [theme, setTheme] = useState<ThemeName>(initialTheme);
  const [options, setOptions] = useState<ReviewOptions>(initialOptions);
  const [reviewMode, setReviewModeState] = useState<ReviewMode>(initialReviewMode);
  const [typography, setTypography] = useState<TypographyPreferences>(initialTypography ?? DEFAULT_TYPOGRAPHY);
  const [learnEnabled, setLearnEnabled] = useState(initialLearnEnabled);
  const [reviewError, setReviewError] = useState(restored?.reviewError ?? "");
  const [pendingFeature, setPendingFeature] = useState<"Second Look" | "Edits" | "Learn" | null>(null);
  const [savedTopics, setSavedTopics] = useState<Set<string>>(new Set(initialSavedTopics));
  const [savedArticles, setSavedArticles] = useState<Set<string>>(new Set(initialSavedArticles));
  const [secondLookFeedback, setSecondLookFeedback] = useState<Record<string, SecondLookFeedbackValue | undefined>>(compatible ? restored?.secondLookFeedback ?? {} : {});
  const reviewTrace = useRef<ClientLatencyTrace | null>(null);
  const learnTrace = useRef<ClientLatencyTrace | null>(null);
  const requestGeneration = useRef(0);
  const [undo, setUndo] = useState<AppliedChange[]>(restored?.undo ?? []);
  const [appliedEdits, setAppliedEdits] = useState<string[]>(restored?.appliedEdits ?? []);
  const [impressionApplied, setImpressionApplied] = useState(restored?.impressionApplied ?? false);
  const [guideDismissed, setGuideDismissed] = useState(restored?.guideDismissed ?? false);
  const [applicationMessage, setApplicationMessage] = useState('');
  const [resolution, setResolution] = useState<{ edit: ReportEdit; report: string } | { impression: string[]; report: string } | null>(null);

  const caseContext = useActiveCaseContext({ report, original: originalReport, review, impressionOnly, reviewMode }, caseGeneration, restored?.caseContext);
  const workspaceTab = reviewMode === "full" && learnEnabled ? activeTab : "revisions";
  const reviewState = reviewStateFor(report, analyzedReport, reviewing, Boolean(reviewError), Boolean(review || impressionOnly));
  useEffect(() => {
    memory?.write<WorkspaceSnapshot>(userId, 'workspace', { report, originalReport, analyzedReport, caseGeneration, review, impressionOnly, learn, activeTab, reviewMode, secondLookFeedback, caseContext, guideDismissed, undo, appliedEdits, impressionApplied, reviewError: reviewing ? 'Review interrupted by navigation. Review again.' : reviewError });
  }, [memory, userId, report, originalReport, analyzedReport, caseGeneration, review, impressionOnly, learn, activeTab, reviewMode, secondLookFeedback, caseContext, reviewError, reviewing, guideDismissed, undo, appliedEdits, impressionApplied]);


  useEffect(() => {
    if (initialLearn && reviewMode === "full" && learnEnabled) { setLearn(initialLearn); setActiveTab("learn"); }
  }, [initialLearn]);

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
    setAnalyzedReport(''); setUndo([]); setAppliedEdits([]); setImpressionApplied(false); setApplicationMessage(''); setResolution(null);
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
    setAnalyzedReport('');
    setCaseGeneration(current => current + 1);
    setReview(null); setImpressionOnly(null); setLearn(null);
    setReviewing(false); setLearning(false); setReviewError(""); setSecondLookFeedback({});
  }

  function changeReport(next: string) {
    if (report.trim() && !next.trim()) startNewReport();
    requestGeneration.current++;
    setReview(null); setImpressionOnly(null); setLearn(null); setReviewError(''); setReviewing(false); setLearning(false); setResolution(null);
    setUndo([]); setAppliedEdits([]); setImpressionApplied(false); setApplicationMessage('');
    setReport(next);
  }

  async function reviewReport() {
    if (report.trim().length < 20 || reviewing) return;

    const submittedReport = report;
    setOriginalReport(submittedReport);
    const generation = requestGeneration.current;
    const trace = createClientTrace(reviewMode === "impression_only" ? "impression" : "review");
    reviewTrace.current = trace;
    trace.marks.clientPreprocessingStart = performance.now() - trace.origin;

    setUndo([]); setAppliedEdits([]); setImpressionApplied(false); setApplicationMessage('');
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
      setAnalyzedReport(submittedReport);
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
    const generation = requestGeneration.current;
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
      if (generation === requestGeneration.current) setLearn(nextLearn);
    } catch {
      // Learn can be retried; report results stay intact.
    } finally {
      if (generation === requestGeneration.current) setLearning(false);
    }
  }

  function changeTab(tab: "revisions" | "learn") {
    if (tab === "learn" && (reviewMode !== "full" || !learnEnabled)) return;
    setActiveTab(tab);
    if (tab === "learn" && reviewMode === "full") void loadLearn();
  }

  function commitChange(next: string, label: string, editId?: string, impression?: boolean) {
    if (next === report) { setApplicationMessage('No change applied. The source wording may have changed.'); return; }
    setUndo(current => [...current, { before: report, after: next, label, editId, impression }]);
    if (editId) setAppliedEdits(current => [...current, editId]);
    if (impression) setImpressionApplied(true);
    setReport(next); setApplicationMessage(label);
  }
  function undoChange() {
    const last = undo.at(-1);
    if (!last || last.after !== report) return;
    setReport(last.before); setUndo(current => current.slice(0, -1));
    if (last.editId) setAppliedEdits(current => current.filter(id => id !== last.editId));
    if (last.impression) setImpressionApplied(false);
    setApplicationMessage('Last report change undone.');
  }
  function applyEdit(edit: ReportEdit) {
    if (appliedEdits.includes(edit.id) || !edit.originalText || !report.includes(edit.originalText)) return;
    if (editNeedsResolution(edit)) { setResolution({ edit, report }); return; }
    trackInteraction("edit_apply");
    commitChange(applyReportEdit(report, edit), `${edit.section} edit applied.`, edit.id);
  }

  function applyAll() {
    const impression = (reviewMode === 'impression_only' ? impressionOnly : review)?.impression ?? [];
    if (!impression.length || impressionApplied) return;
    if (impression.some(hasAdvisoryLanguage)) { setResolution({ impression, report }); return; }
    // The Impression action never applies Findings edits implicitly.
    trackInteraction("impression_apply");
    commitChange(replaceImpression(report, impression), 'Impression replaced in the working report.', undefined, true);
  }

  function confirmResolution(wording: string) {
    if (!resolution || report !== resolution.report || hasAdvisoryLanguage(wording)) { setResolution(null); return; }
    if ('edit' in resolution) { commitChange(applyReportEdit(report, resolution.edit, wording), 'Confirmed finding applied.', resolution.edit.id); trackInteraction('edit_apply'); }
    else { commitChange(replaceImpression(report, wording.split(/\n+/).filter(Boolean)), 'Confirmed impression applied.', undefined, true); trackInteraction('impression_apply'); }
    setResolution(null);
  }

  function clearSession() {
    setUndo([]); setAppliedEdits([]); setImpressionApplied(false); setApplicationMessage(''); setResolution(null);
    requestGeneration.current++;
    setReport("");
    setOriginalReport("");
    setAnalyzedReport('');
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
        activeTab={workspaceTab}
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
      />
      <div hidden={!(workspaceTab === "revisions")} className={`workspace revisions-workspace ${reviewMode === "impression_only" ? "impression-only" : !options.secondLook && !options.majorEditsOnly ? "impression-focused" : ""}`}>
        <nav className="review-section-nav" aria-label="Review sections"><a href="#working-report">Report</a>{reviewMode === "full" && (options.secondLook || options.majorEditsOnly) && <a href="#review-suggestions">Suggestions</a>}<a href="#impression-workspace">Impression / Becqi</a></nav>
        <ReportEditor firstUseGuide={!guideDismissed} onDismissGuide={() => setGuideDismissed(true)} submittedReport={originalReport} value={report} onChange={changeReport} onNewReport={startNewReport} onReview={reviewReport} onRemove={clearSession} reviewing={reviewing} reviewed={Boolean(review || impressionOnly)} reviewState={reviewState} applicationMessage={applicationMessage} canUndo={Boolean(undo.at(-1)?.after === report)} onUndo={undoChange} reviewMode={reviewMode} onReviewModeChange={changeReviewMode} />
        {reviewMode === "full" && <RevisionsPane review={review} report={report} reviewState={reviewState} appliedEdits={appliedEdits} options={options} loading={reviewing} onApplyEdit={applyEdit} onApplyAll={applyAll} secondLookFeedback={secondLookFeedback} onSecondLookFeedback={voteSecondLook} />}
        <RevisionsRightColumn impressionProps={{ impression: (reviewMode === "full" ? review : impressionOnly)?.impression ?? [], reviewState, applied: impressionApplied, reconciliationAlerts: reviewMode === "impression_only" ? impressionOnly?.reconciliationAlerts ?? [] : [], loading: reviewing, error: reviewError, onApplyAll: applyAll }} becqiProps={{ reviewMode, caseContext, userId }}/>
      </div>
      {workspaceTab === "learn" && <div className="workspace learn-workspace"><section className="results-pane learn-results"><LearnPane onReviewReport={() => changeTab("revisions")} learn={learn} loading={learning} hasReview={Boolean(review) || Boolean(learn)} hasTopics={Boolean(review && learnTopicKeys(review).length) || Boolean(learn?.topics.length)} savedTopics={savedTopics} savedArticles={savedArticles} onToggleTopic={toggleSaveTopic} onToggleArticle={toggleSaveArticle}/></section></div>}
      {pendingFeature && <ExitImpressionOnlyDialog feature={pendingFeature} onCancel={() => setPendingFeature(null)} onContinue={continueFeatureIntent} />}
      {resolution && <ResolveReportDialog title={'edit' in resolution ? 'Resolve finding before applying' : 'Resolve impression before applying'} original={'edit' in resolution ? resolution.edit.originalText : report.match(/IMPRESSION\s*:[\s\S]*$/i)?.[0] ?? 'No existing impression'} advice={'edit' in resolution ? `${resolution.edit.replacementText}\n${resolution.edit.why}` : resolution.impression.join('\n')} onCancel={() => setResolution(null)} onConfirm={confirmResolution}/>}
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
