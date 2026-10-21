"use client";

import { usePrivilegedSession } from "@/lib/developer-database/browser-session";
import { PrivilegedTransportError } from "@/lib/developer-database/browser-transport";
import { AlertTriangle, Info, Save, Search, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState, useRef, type FormEvent, type MouseEvent as ReactMouseEvent } from "react";
import type { SecondLookCorpusRow } from "@/lib/second-look/catalog";
import type { SecondLookPurgePreview } from "@/lib/second-look/purgeTypes";
import type { CanonicalTaxonomyOption, SecondLookTaxonomyCatalog, TaxonomyDimension } from "@/lib/second-look/taxonomyTypes";

type Filter = "all" | "under_sampled" | "candidate" | "validated" | "low_utility" | "deprecated" | "low_feedback" | "conflicting" | "recent" | "duplicates";
type HelpTopic = keyof typeof HEADER_HELP;
type HelpPopover = { topic: HelpTopic; top: number; left: number };
type ContextRuleKey = "includeStudyTypes" | "excludeStudyTypes" | "includeModalities" | "excludeModalities" | "includeBodyRegions" | "excludeBodyRegions" | "includeContextTags" | "excludeContextTags";
type EditDraft = {
  conceptId: string;
  conceptKey: string;
  displayName: string;
  canonicalPromptText: string;
  defaultSeverity: "high" | "medium" | "low";
  contextRules: Record<ContextRuleKey, string[]>;
  note: string;
};
type CandidateDraft = { displayName: string; description: string; modalityKey: string; targetValueId: string };
type PurgeDialog = {
  rowLabel: string;
  previews: SecondLookPurgePreview[];
  selectedReviewEventId: string;
  confirmed: boolean;
  loading: boolean;
  error: string | null;
  uncertain?: boolean;
};

const HEADER_HELP = {
  Concept: "The stable clinical association, its machine-readable concept key, and the wording shown to users.",
  Context: "The study type, modality, body region, severity, and PHI-free context in which this concept was shown.",
  Status: "The concept lifecycle: candidate, validated, low utility, or deprecated. Alias count shows alternate keys mapped to it.",
  Coverage: "The percentage and number of eligible beta users who have seen this concept in this context. Exposures is the total number of times it was shown.",
  Feedback: "Distinct users who rated the concept Useful or Not useful. Utility is Useful ratings divided by all user ratings; feedback coverage uses all eligible beta users.",
  Dates: "The first and most recent time this concept was displayed in this context.",
  Actions: "",
} as const;

const CONTEXT_RULE_FIELDS: Array<{ key: ContextRuleKey; label: string; help: string; dimension: TaxonomyDimension; opposite: ContextRuleKey }> = [
  { key: "includeStudyTypes", label: "Only these study types", help: "Eligible only for the selected canonical examinations.", dimension: "study_type", opposite: "excludeStudyTypes" },
  { key: "excludeStudyTypes", label: "Exclude study types", help: "Ineligible for the selected canonical examinations.", dimension: "study_type", opposite: "includeStudyTypes" },
  { key: "includeModalities", label: "Only these modalities", help: "Eligible only for the selected canonical modalities.", dimension: "modality", opposite: "excludeModalities" },
  { key: "excludeModalities", label: "Exclude modalities", help: "Ineligible for the selected canonical modalities.", dimension: "modality", opposite: "includeModalities" },
  { key: "includeBodyRegions", label: "Only these body regions", help: "Eligible only for the selected canonical regions.", dimension: "body_region", opposite: "excludeBodyRegions" },
  { key: "excludeBodyRegions", label: "Exclude body regions", help: "Ineligible for the selected canonical regions.", dimension: "body_region", opposite: "includeBodyRegions" },
  { key: "includeContextTags", label: "Require any context tag", help: "At least one selected canonical context must be present.", dimension: "context_tag", opposite: "excludeContextTags" },
  { key: "excludeContextTags", label: "Exclude context tags", help: "Ineligible when any selected canonical context is present.", dimension: "context_tag", opposite: "includeContextTags" },
];

export function SecondLookCorpusReview({ initialRows, coverageTarget, initialTaxonomy }: { initialRows: SecondLookCorpusRow[]; coverageTarget: number; initialTaxonomy: SecondLookTaxonomyCatalog }) {
  const session = usePrivilegedSession();
  const purgeExecuting = useRef(false);
  const lifetime = useRef(new AbortController()), purgeGeneration = useRef(0), refreshGeneration = useRef(0);
  useEffect(() => { const controller = new AbortController(); lifetime.current = controller; return () => { controller.abort(); purgeGeneration.current++; refreshGeneration.current++; }; }, [session]);
  const corpusRequest = (init: RequestInit = {}) => session.request('corpus', init.method ?? 'GET', init.body ? JSON.parse(String(init.body)) : undefined, lifetime.current.signal);
  const [rows, setRows] = useState(initialRows);
  const [taxonomy, setTaxonomy] = useState(initialTaxonomy);
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState("coverage");
  const [busy, setBusy] = useState<string | null>(null);
  const [help, setHelp] = useState<HelpPopover | null>(null);
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [candidateDrafts, setCandidateDrafts] = useState<Record<string, CandidateDraft>>({});
  const [purgeDialog, setPurgeDialog] = useState<PurgeDialog | null>(null);
  const [purgeSaving, setPurgeSaving] = useState(false);
  useEffect(() => {
    if (!help) return;
    const close = () => setHelp(null);
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [help]);
  useEffect(() => {
    if (!editDraft) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !editSaving) setEditDraft(null);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [editDraft, editSaving]);
  useEffect(() => {
    if (!purgeDialog) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !purgeSaving) closePurge();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [purgeDialog, purgeSaving]);
  const duplicateNames = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of rows) { const key = normalizeName(row.displayName); counts.set(key, (counts.get(key) ?? 0) + 1); }
    return new Set([...counts].filter(([, count]) => count > 1).map(([key]) => key));
  }, [rows]);
  const visible = useMemo(() => rows.filter(row => matchesFilter(row, filter, coverageTarget, duplicateNames)).sort((a, b) =>
    sort === "recent" ? Date.parse(b.createdAt) - Date.parse(a.createdAt)
      : sort === "utility" ? (b.utilityRate ?? -1) - (a.utilityRate ?? -1)
        : sort === "feedback" ? a.feedbackCoverageRate - b.feedbackCoverageRate
          : a.coverageRate - b.coverageRate,
  ), [rows, filter, sort, coverageTarget, duplicateNames]);

  async function mutate(row: SecondLookCorpusRow, action: string) {
    if (action === "deprecate" && !window.confirm("Retire this concept from future use without deleting historical relationships?")) return;
    let payload: Record<string, unknown> = { action, conceptId: row.conceptId };
    if (action === "merge") {
      const targetConceptId = window.prompt("Canonical target concept ID"); if (!targetConceptId) return;
      if (!window.confirm("Merge this concept and remap its aliases to the selected existing concept? This changes catalog relationships.")) return;
      payload = { ...payload, targetConceptId };
    } else if (action === "alias") {
      const aliasKey = window.prompt("Alias key (lowercase_with_underscores)"); if (!aliasKey) return;
      payload = { ...payload, aliasKey };
    }
    setBusy(row.conceptId);
    try {
      const response = await corpusRequest({ method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (!response.ok) throw new Error((await response.json()).error ?? "Update failed.");
      await refreshRows();
    } catch (error) { window.alert(error instanceof Error ? error.message : "Update failed."); }
    finally { setBusy(null); }
  }

  function openEditor(row: SecondLookCorpusRow) {
    setHelp(null);
    setEditError(null);
    setEditDraft({
      conceptId: row.conceptId,
      conceptKey: row.conceptKey,
      displayName: row.displayName,
      canonicalPromptText: row.canonicalPromptText ?? "",
      defaultSeverity: row.defaultSeverity,
      contextRules: Object.fromEntries(CONTEXT_RULE_FIELDS.map(field => [field.key, [...(row.contextRules[field.key] ?? [])]])) as Record<ContextRuleKey, string[]>,
      note: "",
    });
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editDraft || editSaving) return;
    const displayName = editDraft.displayName.trim();
    const canonicalPromptText = editDraft.canonicalPromptText.trim();
    if (displayName.length < 2) { setEditError("Display name must contain at least two characters."); return; }
    const contextRules = Object.fromEntries(CONTEXT_RULE_FIELDS.flatMap(field => editDraft.contextRules[field.key].length ? [[field.key, editDraft.contextRules[field.key]]] : []));
    const conflict = CONTEXT_RULE_FIELDS.find(field => editDraft.contextRules[field.key].some(value => editDraft.contextRules[field.opposite].includes(value)));
    if (conflict) { setEditError(`${conflict.label} conflicts with its matching include/exclude rule.`); return; }

    setEditSaving(true);
    setEditError(null);
    try {
      const response = await corpusRequest({
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "edit",
          conceptId: editDraft.conceptId,
          displayName,
          canonicalPromptText: canonicalPromptText || null,
          defaultSeverity: editDraft.defaultSeverity,
          contextRules,
          ...(editDraft.note.trim() ? { note: editDraft.note.trim() } : {}),
        }),
      });
      if (!response.ok) throw new Error((await response.json()).error ?? "Changes could not be saved.");
      await refreshRows();
      setEditDraft(null);
    } catch (error) {
      setEditError(error instanceof Error ? error.message : "Changes could not be saved.");
    } finally {
      setEditSaving(false);
    }
  }

  async function refreshRows() {
    const generation = ++refreshGeneration.current;
    const refreshed = await corpusRequest({ cache: "no-store" });
    if (!refreshed.ok) throw new Error("Updated, but the corpus could not be refreshed.");
    const payload = await refreshed.json();
    if (generation !== refreshGeneration.current || lifetime.current.signal.aborted || session.blocked) return;
    setRows(payload.rows);
    setTaxonomy(payload.taxonomy);
  }

  function candidateDraft(candidate: CanonicalTaxonomyOption) {
    return candidateDrafts[candidate.id] ?? {
      displayName: candidate.label,
      description: candidate.description ?? "",
      modalityKey: candidate.modalityKey ?? "other",
      targetValueId: "",
    };
  }

  function updateCandidateDraft(candidate: CanonicalTaxonomyOption, changes: Partial<CandidateDraft>) {
    setCandidateDrafts(current => ({ ...current, [candidate.id]: { ...candidateDraft(candidate), ...changes } }));
  }

  async function mutateCandidate(candidate: CanonicalTaxonomyOption, action: "taxonomy_activate" | "taxonomy_deprecate" | "taxonomy_map" | "taxonomy_edit" | "taxonomy_alias") {
    if (action === "taxonomy_deprecate" && !window.confirm("Retire this classification without deleting historical relationships?")) return;
    if (action === "taxonomy_map" && !window.confirm("Match this candidate to an existing concept and remap its existing relationships?")) return;
    const draft = candidateDraft(candidate);
    let payload: Record<string, unknown> = { action, valueId: candidate.id };
    if (action === "taxonomy_map") {
      if (!draft.targetValueId) { window.alert("Choose a canonical value to map this candidate to."); return; }
      payload = { ...payload, targetValueId: draft.targetValueId };
    } else if (action === "taxonomy_edit") {
      payload = { ...payload, displayName: draft.displayName, description: draft.description.trim() || null, modalityKey: candidate.dimension === "study_type" ? draft.modalityKey : null };
    } else if (action === "taxonomy_alias") {
      const aliasKey = window.prompt("Alias key (lowercase_with_underscores)");
      if (!aliasKey) return;
      payload = { ...payload, aliasKey };
    }
    setBusy(candidate.id);
    try {
      const response = await corpusRequest({ method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (!response.ok) throw new Error((await response.json()).error ?? "Taxonomy update failed.");
      await refreshRows();
      setCandidateDrafts(current => { const next = { ...current }; delete next[candidate.id]; return next; });
    } catch (error) { window.alert(error instanceof Error ? error.message : "Taxonomy update failed."); }
    finally { setBusy(null); }
  }

  async function openPurge(row: SecondLookCorpusRow) {
    if (!row.contextScope) return;
    const generation = ++purgeGeneration.current;
    setHelp(null);
    setBusy(row.conceptId);
    setPurgeDialog({ rowLabel: row.displayName, previews: [], selectedReviewEventId: "", confirmed: false, loading: true, error: null });
    try {
      const response = await corpusRequest({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conceptId: row.conceptId, contextScope: row.contextScope }),
      });
      if (!response.ok) throw new Error((await response.json()).error ?? "Purge preview failed.");
      const payload = await response.json() as { previews: SecondLookPurgePreview[] };
      if (generation !== purgeGeneration.current || lifetime.current.signal.aborted) return;
      setPurgeDialog(current => current ? {
        ...current,
        previews: payload.previews,
        selectedReviewEventId: payload.previews[0]?.reviewEventId ?? "",
        loading: false,
      } : null);
    } catch (error) {
      if (generation !== purgeGeneration.current || lifetime.current.signal.aborted) return;
      setPurgeDialog(current => current ? { ...current, loading: false, error: error instanceof Error ? error.message : "Purge preview failed." } : null);
    } finally { setBusy(null); }
  }

  function closePurge() { purgeGeneration.current++; setPurgeDialog(null); }

  async function executePurge() {
    if (purgeExecuting.current || purgeDialog?.uncertain || !purgeDialog?.confirmed || !purgeDialog.selectedReviewEventId || purgeSaving) return;
    purgeExecuting.current = true; setPurgeSaving(true);
    setPurgeDialog(current => current ? { ...current, error: null } : null);
    try {
      const response = await corpusRequest({
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewEventId: purgeDialog.selectedReviewEventId, confirmation: "PURGE" }),
      });
      if (!response.ok) throw new Error((await response.json()).error ?? "Review purge failed.");
      await refreshRows();
      closePurge();
    } catch (error) {
      setPurgeDialog(current => current ? { ...current, error: error instanceof Error ? error.message : "Review purge failed.", uncertain: error instanceof PrivilegedTransportError && error.code === "uncertain", confirmed: false } : null);
    } finally { purgeExecuting.current = false; setPurgeSaving(false); }
  }

  function openHelp(topic: HelpTopic, event: ReactMouseEvent<HTMLButtonElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const width = topic === "Actions" ? 360 : 270;
    const left = Math.max(12, Math.min(bounds.left - 12, window.innerWidth - width - 12));
    setHelp(current => current?.topic === topic ? null : { topic, top: bounds.bottom + 8, left });
  }

  return <main className="developer-corpus">
    <header><div><p className="developer-kicker">Protected developer tool</p><h1>Second Look corpus</h1><p>Contextual utility evidence from distinct beta users. Manual catalog decisions remain authoritative.</p></div></header>
    <div className="developer-toolbar">
      <label>Filter <select value={filter} onChange={event => setFilter(event.target.value as Filter)}>{["all","under_sampled","candidate","validated","low_utility","deprecated","low_feedback","conflicting","recent","duplicates"].map(value => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}</select></label>
      <label>Sort <select value={sort} onChange={event => setSort(event.target.value)}><option value="coverage">Coverage ascending</option><option value="feedback">Feedback coverage</option><option value="utility">Utility descending</option><option value="recent">Recently discovered</option></select></label>
      <span>{visible.length} context rows · target {formatPercent(coverageTarget)}</span>
    </div>
    <div className="developer-table-wrap"><table className="developer-table"><thead><tr>
      <th><TableHeading label="Concept" onOpen={openHelp} /></th>
      <th><TableHeading label="Context" onOpen={openHelp} /></th>
      <th><TableHeading label="Status" onOpen={openHelp} /></th>
      <th><TableHeading label="Coverage" onOpen={openHelp} /></th>
      <th><TableHeading label="Feedback" onOpen={openHelp} /></th>
      <th><TableHeading label="Dates" onOpen={openHelp} /></th>
      <th><TableHeading label="Actions" onOpen={openHelp} /></th>
    </tr></thead>
      <tbody>{visible.map(row => <tr key={`${row.conceptId}:${row.contextScope ?? "none"}`}>
        <td><strong>{row.displayName}</strong><code>{row.conceptKey}</code><small>{row.canonicalPromptText ?? "No canonical wording"}</small></td>
        <td><strong>{row.canonicalStudyType ?? "Not exposed"}</strong><small>{[row.modality, row.bodyRegion, row.severity].filter(Boolean).join(" · ")}</small><code>{row.contextScope ?? "—"}</code></td>
        <td><span className={`catalog-status ${row.lifecycleStatus}`}>{row.lifecycleStatus.replace("_", " ")}</span><small>{row.aliasCount} aliases</small></td>
        <td><strong>{formatPercent(row.coverageRate)}</strong><small>{row.uniqueUsersShown}/{row.eligibleBetaUserCount} users · {row.totalExposures} exposures</small></td>
        <td><strong>{row.utilityRate == null ? "No ratings" : formatPercent(row.utilityRate)}</strong><small>{row.usefulUsers} useful · {row.notUsefulUsers} not useful</small><small>{formatPercent(row.feedbackCoverageRate)} eligible-user coverage</small></td>
        <td><small>First {formatDate(row.firstSeen)}</small><small>Last {formatDate(row.lastSeen)}</small></td>
        <td><div className="corpus-actions">
          {row.lifecycleStatus !== "validated" && <button title="Approve this concept for the global corpus." disabled={busy === row.conceptId} onClick={() => mutate(row, "validate")}>Validate</button>}
          {row.lifecycleStatus !== "low_utility" && <button title="Remove this concept from routine selection while preserving its history." disabled={busy === row.conceptId} onClick={() => mutate(row, "mark_low_utility")}>Low utility</button>}
          {row.lifecycleStatus !== "deprecated" && <button title="Retire an obsolete, inappropriate, or superseded concept." disabled={busy === row.conceptId} onClick={() => mutate(row, "deprecate")}>Deprecate</button>}
          {row.lifecycleStatus !== "candidate" && <button title="Return this concept to candidate status." disabled={busy === row.conceptId} onClick={() => mutate(row, "restore")}>Restore</button>}
          <button title="Change wording, severity, or contextual applicability." disabled={busy === row.conceptId} onClick={() => openEditor(row)}>Edit</button><button title="Consolidate this concept into another canonical concept." disabled={busy === row.conceptId} onClick={() => mutate(row, "merge")}>Merge</button><button title="Add another machine-readable key for this concept." disabled={busy === row.conceptId} onClick={() => mutate(row, "alias")}>Alias</button>
          {row.contextScope && <button className="purge-source-button" title="Permanently remove every Phase I observation generated by one source review." disabled={busy === row.conceptId} onClick={() => openPurge(row)}><Trash2 size={11} /> Purge source review</button>}
        </div></td>
      </tr>)}</tbody></table></div>
    <section className="taxonomy-review-panel" aria-labelledby="taxonomy-review-title">
      <div className="taxonomy-review-heading">
        <div><p className="developer-kicker">Controlled vocabulary</p><h2 id="taxonomy-review-title">Taxonomy candidates</h2><p>Resolve unknown study types and clinical context keys before using them in applicability rules.</p></div>
        <span>{taxonomy.candidates.length} awaiting review</span>
      </div>
      {taxonomy.candidates.length === 0 ? <p className="taxonomy-empty">No unresolved taxonomy values.</p> : <div className="taxonomy-candidate-list">
        {taxonomy.candidates.map(candidate => {
          const draft = candidateDraft(candidate);
          const targets = taxonomy.options.filter(option => option.dimension === candidate.dimension);
          const modalities = taxonomy.options.filter(option => option.dimension === "modality");
          return <article className="taxonomy-candidate" key={candidate.id}>
            <div className="taxonomy-candidate-identity"><span>{dimensionLabel(candidate.dimension)}</span><code>{candidate.key}</code></div>
            <div className="taxonomy-candidate-fields">
              <label className="catalog-field"><span>Display label</span><input value={draft.displayName} onChange={event => updateCandidateDraft(candidate, { displayName: event.target.value })} /></label>
              {candidate.dimension === "study_type" && <label className="catalog-field"><span>Canonical modality</span><select value={draft.modalityKey} onChange={event => updateCandidateDraft(candidate, { modalityKey: event.target.value })}>{modalities.map(option => <option value={option.key} key={option.id}>{option.label} · {option.key}</option>)}</select></label>}
              <label className="catalog-field taxonomy-description"><span>Description</span><input value={draft.description} onChange={event => updateCandidateDraft(candidate, { description: event.target.value })} /></label>
            </div>
            <div className="taxonomy-map-row">
              <label className="catalog-field"><span>Map to existing canonical value</span><select value={draft.targetValueId} onChange={event => updateCandidateDraft(candidate, { targetValueId: event.target.value })}><option value="">Choose a {dimensionLabel(candidate.dimension).toLowerCase()}…</option>{targets.map(option => <option value={option.id} key={option.id}>{option.label} · {option.key}</option>)}</select></label>
              <button type="button" disabled={busy === candidate.id || !draft.targetValueId} onClick={() => mutateCandidate(candidate, "taxonomy_map")}>Match to existing concept</button>
            </div>
            <div className="taxonomy-candidate-actions">
              <button type="button" disabled={busy === candidate.id} onClick={() => mutateCandidate(candidate, "taxonomy_edit")}>Save details</button>
              <button type="button" disabled={busy === candidate.id} onClick={() => mutateCandidate(candidate, "taxonomy_activate")} title="Creates this as a new canonical concept.">Approve as new concept</button>
              <button type="button" disabled={busy === candidate.id} onClick={() => mutateCandidate(candidate, "taxonomy_alias")}>Add alias</button>
              <button type="button" className="danger" disabled={busy === candidate.id} onClick={() => mutateCandidate(candidate, "taxonomy_deprecate")}>Deprecate</button>
            </div>
          </article>;
        })}
      </div>}
    </section>
    {help && <aside className={`header-help-overlay ${help.topic === "Actions" ? "wide" : ""}`} style={{ top: help.top, left: help.left }} role="dialog" aria-label={`About the ${help.topic} column`}>
      <div className="header-help-title"><strong>{help.topic}</strong><button type="button" aria-label="Close information" onClick={() => setHelp(null)}><X size={14} /></button></div>
      {help.topic === "Actions" ? <ActionDescriptions /> : <p>{HEADER_HELP[help.topic]}</p>}
    </aside>}
    {editDraft && <div className="catalog-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !editSaving) setEditDraft(null); }}>
      <section className="catalog-edit-modal" role="dialog" aria-modal="true" aria-labelledby="catalog-edit-title">
        <div className="catalog-modal-header">
          <div><span>Edit global concept</span><h2 id="catalog-edit-title">{editDraft.displayName}</h2><code>{editDraft.conceptKey}</code></div>
          <button type="button" aria-label="Close editor" disabled={editSaving} onClick={() => setEditDraft(null)}><X size={18} /></button>
        </div>
        <form onSubmit={saveEdit}>
          <section className="catalog-form-section">
            <div className="catalog-form-heading"><h3>Wording and severity</h3><p>These values define how the canonical concept is presented and prioritized.</p></div>
            <label className="catalog-field"><span>Display name</span><input autoFocus value={editDraft.displayName} maxLength={180} onChange={event => setEditDraft({ ...editDraft, displayName: event.target.value })} /><small>Short, recognizable name shown in the corpus.</small></label>
            <label className="catalog-field"><span>Canonical prompt text</span><textarea rows={3} value={editDraft.canonicalPromptText} maxLength={500} onChange={event => setEditDraft({ ...editDraft, canonicalPromptText: event.target.value })} /><small>Preferred wording for this clinical check. It may be left blank for a candidate.</small></label>
            <label className="catalog-field compact"><span>Default severity</span><select value={editDraft.defaultSeverity} onChange={event => setEditDraft({ ...editDraft, defaultSeverity: event.target.value as EditDraft["defaultSeverity"] })}><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></label>
          </section>
          <section className="catalog-form-section">
            <div className="catalog-form-heading"><h3>Context applicability</h3><p>Search canonical labels, keys, or aliases. Selected rules store stable registry identities.</p></div>
            <div className="catalog-context-grid">{CONTEXT_RULE_FIELDS.map(field => <TaxonomyMultiSelect
              key={field.key}
              label={field.label}
              help={field.help}
              dimension={field.dimension}
              options={taxonomy.options}
              candidates={taxonomy.candidates}
              selected={editDraft.contextRules[field.key]}
              blocked={editDraft.contextRules[field.opposite]}
              onChange={selected => setEditDraft({ ...editDraft, contextRules: { ...editDraft.contextRules, [field.key]: selected } })}
            />)}</div>
          </section>
          <section className="catalog-form-section">
            <div className="catalog-form-heading"><h3>Curation note</h3><p>Optional internal context for this change. It is recorded with the catalog update.</p></div>
            <label className="catalog-field"><span>Note</span><textarea rows={2} value={editDraft.note} maxLength={1000} placeholder="Why is this wording or context being changed?" onChange={event => setEditDraft({ ...editDraft, note: event.target.value })} /></label>
          </section>
          {editError && <div className="catalog-form-error" role="alert">{editError}</div>}
          <div className="catalog-modal-actions"><button type="button" className="secondary-button" disabled={editSaving} onClick={() => setEditDraft(null)}>Cancel</button><button type="submit" className="primary-button" disabled={editSaving}><Save size={14} /> {editSaving ? "Saving…" : "Save changes"}</button></div>
        </form>
      </section>
    </div>}
    {purgeDialog && <div className="catalog-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !purgeSaving) closePurge(); }}>
      <section className="catalog-edit-modal purge-review-modal" role="dialog" aria-modal="true" aria-labelledby="purge-review-title">
        <div className="catalog-modal-header purge-modal-header">
          <div><span>Destructive maintenance</span><h2 id="purge-review-title">Purge source review</h2><p>{purgeDialog.rowLabel}</p></div>
          <button type="button" aria-label="Close purge confirmation" disabled={purgeSaving} onClick={() => closePurge()}><X size={18} /></button>
        </div>
        <div className="purge-modal-content">
          {purgeDialog.loading ? <p className="purge-loading">Calculating the complete server-side deletion scope…</p> : purgeDialog.error && !purgeDialog.previews.length ? <div className="catalog-form-error" role="alert">{purgeDialog.error}</div> : <PurgeReviewContents dialog={purgeDialog} onChange={changes => setPurgeDialog({ ...purgeDialog, ...changes })} />}
          {purgeDialog.error && purgeDialog.previews.length > 0 && <div className="catalog-form-error" role="alert">{purgeDialog.error}</div>}
        </div>
        <div className="catalog-modal-actions"><button type="button" className="secondary-button" disabled={purgeSaving} onClick={() => closePurge()}>Cancel</button><button type="button" className="danger-button" disabled={purgeSaving || purgeDialog.uncertain || purgeDialog.loading || !purgeDialog.confirmed || !purgeDialog.selectedReviewEventId} onClick={executePurge}><Trash2 size={14} /> {purgeSaving ? "Purging…" : "Permanently purge review data"}</button></div>
      </section>
    </div>}
  </main>;
}

function TableHeading({ label, onOpen }: { label: HelpTopic; onOpen: (topic: HelpTopic, event: ReactMouseEvent<HTMLButtonElement>) => void }) {
  return <span className="table-heading">
    <span>{label}</span>
    <button type="button" className="header-info-button" aria-label={`About the ${label} column`} title={`About ${label}`} onClick={event => onOpen(label, event)}><Info size={13} aria-hidden="true" /></button>
  </span>;
}

function ActionDescriptions() {
  return <div className="action-descriptions">
    <p><strong>Validate</strong> Approves the concept for the global corpus.</p>
    <p><strong>Low utility</strong> Removes it from routine selection but preserves its history.</p>
    <p><strong>Deprecate</strong> Retires an obsolete, inappropriate, or superseded concept.</p>
    <p><strong>Restore</strong> Returns it to candidate status.</p>
    <p><strong>Edit</strong> Changes wording, severity, or contextual applicability.</p>
    <p><strong>Merge</strong> Consolidates it into another canonical concept without deleting history.</p>
    <p><strong>Alias</strong> Adds another machine-readable key that resolves to this concept.</p>
    <p><strong>Purge source review</strong> Permanently removes all Phase I observations from one erroneous source review, then deletes only candidates that become safe orphans.</p>
  </div>;
}

function PurgeReviewContents({ dialog, onChange }: { dialog: PurgeDialog; onChange: (changes: Partial<PurgeDialog>) => void }) {
  const selected = dialog.previews.find(preview => preview.reviewEventId === dialog.selectedReviewEventId);
  if (!selected) return <p className="purge-loading">No source review is available.</p>;
  return <>
    {dialog.previews.length > 1 && <section className="purge-source-picker">
      <h3>Choose the erroneous source review</h3>
      <p>This corpus row was observed in multiple reviews. Select the review whose entire Phase I contribution should be removed.</p>
      <div>{dialog.previews.map(preview => <label className={preview.reviewEventId === dialog.selectedReviewEventId ? "selected" : ""} key={preview.reviewEventId}>
        <input type="radio" name="purge-review-source" checked={preview.reviewEventId === dialog.selectedReviewEventId} onChange={() => onChange({ selectedReviewEventId: preview.reviewEventId, confirmed: false })} />
        <span><strong>{formatDateTime(preview.createdAt)}</strong><code>{preview.requestId}</code><small>{preview.exposureCount} exposures</small></span>
      </label>)}</div>
    </section>}
    <section className="purge-warning">
      <AlertTriangle size={20} aria-hidden="true" />
      <div><h3>This permanently deletes the selected review’s Phase I data.</h3><p>The database calculated this scope. Shared canonical records and observations from other reviews will be retained.</p></div>
    </section>
    <section className="purge-source-summary">
      <div><span>Source review</span><strong>{formatDateTime(selected.createdAt)}</strong><code>{selected.requestId}</code></div>
      <div className="purge-count-grid">
        <PurgeCount value={selected.exposureCount} label="Second Look exposures" />
        <PurgeCount value={selected.feedbackEventCount} label="feedback events" />
        <PurgeCount value={selected.feedbacklessExposureCount} label="feedback-less observations" />
        <PurgeCount value={selected.utilityStateCount} label="utility states recalculated" />
        <PurgeCount value={selected.safeCandidateConceptCount} label="orphan candidate concepts deleted" />
        <PurgeCount value={selected.safeCandidateTaxonomyCount} label="orphan taxonomy candidates deleted" />
      </div>
      {selected.legacyFeedbackCount > 0 && <p className="purge-retained">The same operation also removes {selected.legacyFeedbackCount} linked compatibility feedback {selected.legacyFeedbackCount === 1 ? "row" : "rows"}.</p>}
      {(selected.retainedConceptCount > 0 || selected.retainedTaxonomyCount > 0) && <p className="purge-retained">Retained as shared or curated: {selected.retainedConceptCount} concepts and {selected.retainedTaxonomyCount} taxonomy values.</p>}
    </section>
    <label className="purge-confirmation"><input type="checkbox" checked={dialog.confirmed} onChange={event => onChange({ confirmed: event.target.checked })} /><span>I understand this permanently deletes the source review event and all attributable Phase I observations. This cannot be undone.</span></label>
  </>;
}

function PurgeCount({ value, label }: { value: number; label: string }) {
  return <div><strong>{value}</strong><span>{label}</span></div>;
}

function TaxonomyMultiSelect({ label, help, dimension, options, candidates, selected, blocked, onChange }: {
  label: string;
  help: string;
  dimension: TaxonomyDimension;
  options: CanonicalTaxonomyOption[];
  candidates: CanonicalTaxonomyOption[];
  selected: string[];
  blocked: string[];
  onChange: (selected: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const allValues = [...options, ...candidates];
  const selectedValues = selected.map(key => allValues.find(value => value.dimension === dimension && value.key === key) ?? {
    id: key,
    dimension,
    key,
    label: key.replaceAll("_", " "),
    status: "candidate" as const,
    aliases: [],
    modalityKey: null,
    description: null,
    createdAt: "",
  });
  const matches = filterTaxonomyOptions(options, dimension, query)
    .filter(option => !selected.includes(option.key))
    .slice(0, 12);

  return <div className="catalog-field taxonomy-multiselect" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
    <span>{label}</span>
    <div className={`taxonomy-selector ${open ? "open" : ""}`}>
      {selectedValues.length > 0 && <div className="taxonomy-chips">{selectedValues.map(value => <span className={`taxonomy-chip ${value.status !== "active" ? "unresolved" : ""}`} key={value.key} title={value.status !== "active" ? "Requires taxonomy normalization before this concept can be saved." : value.key}>
        {value.label}{value.status !== "active" && <em>Needs normalization</em>}
        <button type="button" aria-label={`Remove ${value.label}`} onClick={() => onChange(selected.filter(key => key !== value.key))}><X size={11} /></button>
      </span>)}</div>}
      <div className="taxonomy-search"><Search size={14} aria-hidden="true" /><input value={query} placeholder="Search/select…" onFocus={() => setOpen(true)} onChange={event => { setQuery(event.target.value); setOpen(true); }} /></div>
      {open && <div className="taxonomy-options" role="listbox" aria-label={label}>
        {matches.length ? matches.map(option => {
          const disabled = blocked.includes(option.key);
          return <button type="button" role="option" aria-selected="false" disabled={disabled} key={option.id} title={disabled ? "Already selected in the opposite rule." : option.aliases.length ? `Aliases: ${option.aliases.join(", ")}` : option.key} onMouseDown={event => event.preventDefault()} onClick={() => { onChange([...selected, option.key]); setQuery(""); }}>
            <span>{option.label}<small>{option.key}</small></span>{disabled && <em>Conflicts</em>}
          </button>;
        }) : <p>No active canonical matches.</p>}
      </div>}
    </div>
    <small>{help}</small>
  </div>;
}

export function filterTaxonomyOptions(options: CanonicalTaxonomyOption[], dimension: TaxonomyDimension, query: string) {
  const search = query.trim().toLowerCase();
  return options.filter(option => option.dimension === dimension && option.status === "active")
    .filter(option => !search || [option.label, option.key, ...option.aliases].some(value => value.toLowerCase().includes(search)))
    .sort((a, b) => a.label.localeCompare(b.label));
}

function dimensionLabel(dimension: TaxonomyDimension) {
  if (dimension === "study_type") return "Study type";
  if (dimension === "body_region") return "Body region";
  if (dimension === "context_tag") return "Context tag";
  return "Modality";
}

function matchesFilter(row: SecondLookCorpusRow, filter: Filter, target: number, duplicates: Set<string>) {
  if (filter === "all") return true;
  if (filter === "under_sampled") return row.coverageRate < target;
  if (filter === "low_feedback") return row.feedbackCoverageRate < target;
  if (filter === "conflicting") return row.usefulUsers > 0 && row.notUsefulUsers > 0;
  if (filter === "recent") return Date.now() - Date.parse(row.createdAt) < 30 * 86_400_000;
  if (filter === "duplicates") return duplicates.has(normalizeName(row.displayName)) || row.aliasCount > 0 || Boolean(row.mergedIntoId);
  return row.lifecycleStatus === filter;
}
function normalizeName(value: string) { return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
function formatPercent(value: number) { return new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 1 }).format(value); }
function formatDate(value: string | null) { return value ? new Date(value).toLocaleDateString() : "—"; }
function formatDateTime(value: string) { return new Date(value).toLocaleString(); }

