"use client";
import {requestPrimaryClinical,ClinicalTransportError} from '@/lib/clinical/browser-transport';
import {createClinicalRequestOwner} from '@/lib/clinical/request-owner';
import {createClient} from '@/lib/supabase/client';

import { SavedResourcesProvider, SavedResourceNotice, useWorkspaceSavedResources } from "@/lib/library/use-saved-resources";
import { useBrowserLearn } from "@/lib/learn/use-browser-learn";

import { RevisionsRightColumn } from "@/components/RevisionsRightColumn";
import { useActiveCaseContext } from "@/lib/case-context/use-active-case";
import { SupportingUserProvider, useFeedbackSender, useInteractionTracking } from "@/lib/supporting/browser-hooks";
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
  initialTypography: TypographyPreferences;
};

type AppliedChange = { before: string; after: string; label: string; editId?: string; impression?: boolean };
type WorkspaceSnapshot = { guideDismissed?: boolean; undo?: AppliedChange[]; appliedEdits?: string[]; impressionApplied?: boolean; report: string; originalReport: string; analyzedReport: string; caseGeneration: number; review: ReviewResponse | null; impressionOnly: ImpressionOnlyResponse | null; learn: LearnResponse | null; activeTab: 'revisions' | 'learn'; reviewMode: ReviewMode; secondLookFeedback: Record<string, SecondLookFeedbackValue | undefined>; caseContext: ActiveCaseContext | null; reviewError: string; };

function BecquerelWorkspace({ userId, displayName, initialTheme, initialOptions, initialLearnEnabled, initialReviewMode, initialActiveTab, initialTypography }: Props) {
  const trackInteraction = useInteractionTracking();
  const memory = useWorkspaceMemory();
  const [restored] = useState(() => memory?.read<WorkspaceSnapshot>(userId, 'workspace'));
  const compatible = restored?.reviewMode === initialReviewMode;
  const [report, setReport] = useState(restored?.report ?? "");
  const [originalReport, setOriginalReport] = useState(restored?.originalReport ?? "");
  const [analyzedReport, setAnalyzedReport] = useState(restored?.analyzedReport ?? '');
  const [caseGeneration, setCaseGeneration] = useState(restored?.caseGeneration ?? 0);
  const feedbackSender = useFeedbackSender(userId, caseGeneration);
  const [review, setReview] = useState<ReviewResponse | null>(compatible ? restored?.review ?? null : null);
  const [impressionOnly, setImpressionOnly] = useState<ImpressionOnlyResponse | null>(compatible ? restored?.impressionOnly ?? null : null);
  const [reviewing, setReviewing] = useState(false);
  const [activeTab, setActiveTab] = useState<"revisions" | "learn">(initialReviewMode === "full" && initialLearnEnabled ? (initialActiveTab === "learn" ? "learn" : restored?.activeTab ?? initialActiveTab) : "revisions");
  const [theme, setTheme] = useState<ThemeName>(initialTheme);
  const [options, setOptions] = useState<ReviewOptions>(initialOptions);
  const [reviewMode, setReviewModeState] = useState<ReviewMode>(initialReviewMode);
  const [typography, setTypography] = useState<TypographyPreferences>(initialTypography ?? DEFAULT_TYPOGRAPHY);
  const [learnEnabled, setLearnEnabled] = useState(initialLearnEnabled);
  const [reviewError, setReviewError] = useState(restored?.reviewError ?? "");
  const [pendingFeature, setPendingFeature] = useState<"Second Look" | "Edits" | "Learn" | null>(null);
  const savedResources = useWorkspaceSavedResources();
  const savedTopics = savedResources.topicKeys, savedArticles = savedResources.articleKeys;
  const [secondLookFeedback, setSecondLookFeedback] = useState<Record<string, SecondLookFeedbackValue | undefined>>(compatible ? restored?.secondLookFeedback ?? {} : {});
  const reviewTrace = useRef<ClientLatencyTrace | null>(null);
  const requestGeneration = useRef(0);
  const requestOwner = useRef<ReturnType<typeof createClinicalRequestOwner> | null>(null);
  if (!requestOwner.current) requestOwner.current = createClinicalRequestOwner();
  const mounted = useRef(false), sessionAllowed = useRef(true);
  const owner = requestOwner.current;
  const latestSubmissionState=useRef({userId,report,reviewMode,options});
  latestSubmissionState.current={userId,report,reviewMode,options};
  function cancelReview() { owner.cancel(); requestGeneration.current++; reviewTrace.current = null; setReviewing(false); }
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; owner.cancel(); }; }, [owner]);
  useEffect(() => {
    const {data}=createClient().auth.onAuthStateChange((event,session)=>{
      if(session?.user.id===userId){sessionAllowed.current=true;return;}
      if(event!=='SIGNED_OUT'&&!session)return;
      sessionAllowed.current=false; clearSession(); memory?.clear(); setReviewError('Sign in again to review this report.');
    });
    return ()=>data.subscription.unsubscribe();
  },[userId,memory,owner]);
  const [undo, setUndo] = useState<AppliedChange[]>(restored?.undo ?? []);
  const [appliedEdits, setAppliedEdits] = useState<string[]>(restored?.appliedEdits ?? []);
  const [impressionApplied, setImpressionApplied] = useState(restored?.impressionApplied ?? false);
  const [guideDismissed, setGuideDismissed] = useState(restored?.guideDismissed ?? false);
  const [applicationMessage, setApplicationMessage] = useState('');
  const [resolution, setResolution] = useState<{ edit: ReportEdit; report: string } | { impression: string[]; report: string } | null>(null);

  const caseContext = useActiveCaseContext({ report, original: originalReport, review, impressionOnly, reviewMode }, caseGeneration, restored?.caseContext);
  const workspaceTab = reviewMode === "full" && learnEnabled ? activeTab : "revisions";
  const { learn, learning, learnError, retryLearn, resetLearn, cachedCaseLearn } = useBrowserLearn({ userId, context: `${caseGeneration}:${requestGeneration.current}`, reviewMode, enabled: learnEnabled, activeTab: workspaceTab, topicKeys: review ? learnTopicKeys(review) : [], initialCaseLearn: compatible ? restored?.learn ?? null : null, onTab: setActiveTab });
  const reviewState = reviewStateFor(report, analyzedReport, reviewing, Boolean(reviewError), Boolean(review || impressionOnly));
  useEffect(() => {
    memory?.write<WorkspaceSnapshot>(userId, 'workspace', { report, originalReport, analyzedReport, caseGeneration, review, impressionOnly, learn: cachedCaseLearn, activeTab, reviewMode, secondLookFeedback, caseContext, guideDismissed, undo, appliedEdits, impressionApplied, reviewError: reviewing ? 'Review interrupted by navigation. Review again.' : reviewError });
  }, [memory, userId, report, originalReport, analyzedReport, caseGeneration, review, impressionOnly, cachedCaseLearn, activeTab, reviewMode, secondLookFeedback, caseContext, reviewError, reviewing, guideDismissed, undo, appliedEdits, impressionApplied]);


  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    if (!review || !reviewTrace.current) return;
    const trace = reviewTrace.current;
    const frame=requestAnimationFrame(() => {
      if(reviewTrace.current!==trace||!mounted.current)return;
      trace.marks.renderComplete = performance.now() - trace.origin;
      trace.marks.firstUsefulContent = trace.marks.renderComplete;
      publishClientTrace(trace);
      reviewTrace.current = null;
    });
    return ()=>cancelAnimationFrame(frame);
  }, [review]);

  useEffect(() => {
    if (!impressionOnly || !reviewTrace.current) return;
    const trace = reviewTrace.current;
    const frame=requestAnimationFrame(() => {
      if(reviewTrace.current!==trace||!mounted.current)return;
      trace.marks.renderComplete = performance.now() - trace.origin;
      trace.marks.firstUsefulContent = trace.marks.renderComplete;
      publishClientTrace(trace);
      reviewTrace.current = null;
    });
    return ()=>cancelAnimationFrame(frame);
  }, [impressionOnly]);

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
    if(owner.active()&&(next.secondLook!==options.secondLook||next.majorEditsOnly!==options.majorEditsOnly))cancelReview();
    setOptions(next);
    void savePreferences(theme, next, typography).catch(() => setOptions(previous));
  }

  function changeLearnEnabled(next: boolean) {
    const previous = learnEnabled;
    if (next !== learnEnabled) resetLearn();
    setLearnEnabled(next);
    void savePreferences(theme, options, typography, reviewMode, next).catch(() => setLearnEnabled(previous));
  }

  function resetWorkspaceForModeChange() {
    setAnalyzedReport(''); setUndo([]); setAppliedEdits([]); setImpressionApplied(false); setApplicationMessage(''); setResolution(null);
    cancelReview();
    setReport("");
    setOriginalReport("");
    setCaseGeneration(current => current + 1);
    setReview(null);
    setImpressionOnly(null);
    resetLearn();
    setReviewError("");
    setReviewing(false);
    setActiveTab("revisions");
    setSecondLookFeedback({});
    reviewTrace.current = null;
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
    cancelReview();
    setOriginalReport("");
    setAnalyzedReport('');
    setCaseGeneration(current => current + 1);
    setReview(null); setImpressionOnly(null); resetLearn();
    setReviewing(false); setReviewError(""); setSecondLookFeedback({});
  }

  function changeReport(next: string) {
    if (report.trim() && !next.trim()) startNewReport();
    cancelReview();
    setReview(null); setImpressionOnly(null); resetLearn(); setReviewError(''); setReviewing(false); setResolution(null);
    setUndo([]); setAppliedEdits([]); setImpressionApplied(false); setApplicationMessage('');
    setReport(next);
  }

  async function reviewReport() {
    if (report.trim().length < 20 || reviewing || !mounted.current || !sessionAllowed.current) return;
    const abort=owner.begin(); if(!abort)return; // Synchronous: duplicate clicks cannot race React state.
    const submittedReport = report, submittedMode=reviewMode, submittedOptions={...options};
    const generation=++requestGeneration.current;
    const isCurrent=()=>{const latest=latestSubmissionState.current;return mounted.current&&sessionAllowed.current&&owner.owns(abort)&&generation===requestGeneration.current&&latest.userId===userId&&latest.report===submittedReport&&latest.reviewMode===submittedMode&&latest.options.secondLook===submittedOptions.secondLook&&latest.options.majorEditsOnly===submittedOptions.majorEditsOnly;};
    setOriginalReport(submittedReport);
    const trace = createClientTrace(submittedMode === "impression_only" ? "impression" : "review");
    reviewTrace.current = trace;
    trace.marks.clientPreprocessingStart = performance.now() - trace.origin;
    setUndo([]); setAppliedEdits([]); setImpressionApplied(false); setApplicationMessage('');
    setReviewing(true); setReviewError(""); setReview(null); setImpressionOnly(null); setActiveTab("revisions");
    resetLearn(); // Learn remains lazy and tied to this submission.
    try {
      trace.marks.requestStart = performance.now() - trace.origin;
      const result=await requestPrimaryClinical(submittedMode==='impression_only'?{operation:'impression',report:submittedReport}:{operation:'review',report:submittedReport,options:submittedOptions},trace.requestId,abort.signal,userId,{
        onHeaders(response){trace.marks.firstResponse=performance.now()-trace.origin;trace.serverTiming=response.headers.get('server-timing');},
        onComplete(){trace.marks.fullResponse=performance.now()-trace.origin;},
      });
      if(!isCurrent()){if(reviewTrace.current===trace)reviewTrace.current=null;return;}
      trace.marks.renderBegin=performance.now()-trace.origin;
      setAnalyzedReport(submittedReport);
      if(submittedMode==='impression_only')setImpressionOnly(result as ImpressionOnlyResponse);
      else {setReview(result as ReviewResponse);setSecondLookFeedback({});}
    } catch(error) {
      if(isCurrent()){reviewTrace.current=null;setReviewError(error instanceof ClinicalTransportError?error.message:'Review could not be completed. Please try again when ready.');}
    } finally {
      if(owner.finish(abort)&&mounted.current&&generation===requestGeneration.current)setReviewing(false);
    }
  }

  function changeTab(tab: "revisions" | "learn") {
    if (tab === "learn" && (reviewMode !== "full" || !learnEnabled)) return;
    setActiveTab(tab);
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
    cancelReview();
    setReport("");
    setOriginalReport("");
    setAnalyzedReport('');
    setCaseGeneration(current => current + 1);
    setReview(null);
    setImpressionOnly(null);
    resetLearn();
    setReviewError("");
    setActiveTab("revisions");
    setSecondLookFeedback({});
    setReviewing(false);
  }

  function toggleSaveTopic(topic: LearnTopic) {
    const topicKey = topic.topicKey, saving = !savedTopics.has(topicKey);
    void savedResources.mutate('topics', topicKey, saving ? 'POST' : 'DELETE', saving ? { topicKey, title: topic.title, description: topic.imagingPearls[0] ?? topic.associations[0]?.finding ?? "Saved radiology learning topic.", iconKey: null } : { topicKey });
  }
  function toggleSaveArticle(resource: SuggestedReadingResource) {
    const key = `${resource.source}:${resource.id}`, saving = !savedArticles.has(key);
    void savedResources.mutate('articles', key, saving ? 'POST' : 'DELETE', saving ? { sourceType: resource.source, sourceId: resource.id, title: resource.title, summary: resource.summary, publicationYear: resource.publicationYear, url: resource.url } : { sourceType: resource.source, sourceId: resource.id });
  }

  function voteSecondLook(item: SecondLookItem, value: SecondLookFeedbackValue) {
    setSecondLookFeedback((current) => ({ ...current, [item.feedbackId]: value }));
    void feedbackSender.vote(item.feedbackId, value);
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
      {workspaceTab === "learn" && <div className="workspace learn-workspace"><section className="results-pane learn-results"><SavedResourceNotice resources={savedResources} /><LearnPane onReviewReport={() => changeTab("revisions")} learn={learn} loading={learning} error={learnError} onRetry={retryLearn} hasReview={Boolean(review) || Boolean(learn)} hasTopics={Boolean(review && learnTopicKeys(review).length) || Boolean(learn?.topics.length)} savedTopics={savedTopics} savedArticles={savedArticles} onToggleTopic={toggleSaveTopic} onToggleArticle={toggleSaveArticle}/></section></div>}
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
    requestId: crypto.randomUUID(),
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

export function BecquerelApp(props: Props) { return <SupportingUserProvider userId={props.userId}><SavedResourcesProvider userId={props.userId}><BecquerelWorkspace key={props.userId} {...props} /></SavedResourcesProvider></SupportingUserProvider>; }
