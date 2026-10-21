"use client";

import { useOptionalSavedResources } from "@/lib/library/use-saved-resources";
import { normalizeTechnicalNames } from '@/lib/ui/editorial';
import Link from "next/link";
import { trackInteraction } from "@/lib/member-analytics/client";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { BookOpen, Bookmark, BookmarkCheck, CheckCircle2, ChevronDown, ExternalLink, GraduationCap, Lightbulb, Network, Search } from "lucide-react";
import type { LearnResponse, LearnTopic, SuggestedReadingResource } from "@/lib/types";
import { LearnLoadingSkeleton } from "./LoadingSkeleton";

type Props = {
  error?: string; onRetry?: () => void;
  learn: LearnResponse | null; loading: boolean; hasReview: boolean; hasTopics: boolean;
  savedTopics: Set<string>; savedArticles: Set<string>;
  onReviewReport?: () => void;
  onToggleTopic: (topic: LearnTopic) => void;
  onToggleArticle: (resource: SuggestedReadingResource) => void;
};

export function LearnPane({ onReviewReport, learn, loading, error, onRetry, hasReview, hasTopics, savedTopics, savedArticles, onToggleTopic, onToggleArticle }: Props) {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SuggestedReadingResource[] | null>(null);
  const searchGeneration = useRef(0);
  const [searchError, setSearchError] = useState("");
  const [searchedQuery, setSearchedQuery] = useState("");
  const [topicMatches, setTopicMatches] = useState<LearnTopic[]>([]);

  async function submitSearch(event: FormEvent) {
    event.preventDefault();
    const clean = query.trim();
    if (clean.length < 2) { setSearchResults(null); setTopicMatches([]); return; }
    const lower = clean.toLowerCase();
    setTopicMatches((learn?.topics ?? []).filter((topic) => [topic.title, ...topic.imagingPearls, ...topic.associations.map((item) => item.finding)].some((value) => value.toLowerCase().includes(lower))));
    const local = (learn?.suggestedReading ?? []).filter((resource) => `${normalizeTechnicalNames(resource.title)} ${resource.summary ?? ""}`.toLowerCase().includes(lower));
    const generation = ++searchGeneration.current;
    setSearchError(""); setSearchedQuery(clean); setSearchResults(null); setSearching(true);
    try {
      const response = await fetch("/api/radiographics/search", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", body: JSON.stringify({ query: clean }) });
      if (!response.ok) throw new Error("Search unavailable");
      const remote = (await response.json() as { results: SuggestedReadingResource[] }).results;
      if (generation !== searchGeneration.current) return;
      setSearchResults([...new Map([...remote, ...local].map((resource) => [resource.url, resource])).values()]);
    } catch { if (generation === searchGeneration.current) { setSearchResults(local); setSearchError("Article search is unavailable. Local matches are shown below; use Search to retry."); } }
    finally { if (generation === searchGeneration.current) setSearching(false); }
  }

  const changeQuery = (value: string) => { searchGeneration.current++; setSearching(false); setQuery(value); setSearchError(""); setSearchResults(null); setTopicMatches([]); };
  const shell = (content: ReactNode) => <div className="learn-page"><LearnHeading query={query} onQueryChange={changeQuery} onSubmit={submitSearch} searching={searching} />{query && <button className="secondary-button search-reset" type="button" onClick={() => changeQuery("")}>Clear search</button>}{searchError && <p role="alert" className="learn-search-error">{searchError}</p>}{content}</div>;
  const onward = <div className="learn-empty-actions"><button type="button" className="secondary-button" onClick={onReviewReport}>Review a report</button><button type="button" className="secondary-button" onClick={() => document.getElementById("learn-resource-search")?.focus()}>Search resources</button><Link className="secondary-button" href="/profile/library">Open Library</Link></div>;
  if (searching) return shell(<p role="status" className="learn-empty">Searching educational articles…</p>);
  if (searchResults !== null) return shell(<SearchResults topics={topicMatches} resources={searchResults} savedArticles={savedArticles} onToggleArticle={onToggleArticle} query={searchedQuery} />);
  if (loading) return shell(<LearnLoadingSkeleton />);
  if (error) return shell(<section className="learn-card"><p role="alert" className="learn-empty">{error}</p><div className="learn-empty-actions">{onRetry && <button type="button" className="secondary-button" onClick={onRetry}>Retry Learn</button>}</div>{onward}</section>);
  if (!hasReview) return shell(<section className="learn-card"><div className="learn-empty">Search articles above, or run a report review to generate case-linked learning.</div>{onward}</section>);
  if (!hasTopics) return shell(<section className="learn-card"><div className="learn-empty">No high-value learning topics were identified for this report.</div>{onward}</section>);
  if (!learn) return shell(<section className="learn-card"><div className="learn-empty">Learning content could not be loaded.</div>{onward}</section>);


  return shell(<div className="learn-columns content-arrival">
    <div className="learn-column learn-column-left"><CaseLinkedTopics topics={learn.topics} saved={savedTopics} onToggleTopic={onToggleTopic} /><SuggestedReading resources={learn.suggestedReading ?? []} saved={savedArticles} onToggleArticle={onToggleArticle} /></div>
    <div className="learn-column learn-column-right"><CommonAssociations topics={learn.topics} /><BoardPearl topics={learn.topics} resources={learn.suggestedReading ?? []} /></div>
  </div>);
}

function LearnHeading({ query, onQueryChange, onSubmit, searching }: { query: string; onQueryChange: (value: string) => void; onSubmit: (event: FormEvent) => void; searching: boolean }) {
  return <header className="learn-page-header"><div className="learn-heading-copy"><span className="learn-heading-icon"><BookOpen size={22} /></span><div><h1>Learn</h1><p>Case-linked teaching, second-look explanations, and saved reading.</p></div></div>
    <Link className="secondary-button" href="/profile/library">Open Library</Link><form className="learn-search" role="search" onSubmit={onSubmit}><Search size={17} aria-hidden="true" /><input id="learn-resource-search" value={query} onChange={(event) => onQueryChange(event.target.value)} placeholder="Search topic or article..." aria-label="Search topic or article" /><button type="submit" className="secondary-button" disabled={searching || query.trim().length < 2}>{searching ? "Searching" : "Search"}</button></form></header>;
}

function SectionHeader({ icon, title, subtitle }: { icon: ReactNode; title: string; subtitle: string }) {
  return <div className="learn-section-header"><span aria-hidden="true">{icon}</span><div><h2>{title}</h2><p>{subtitle}</p></div></div>;
}

function CaseLinkedTopics({ topics, saved, onToggleTopic }: { topics: LearnTopic[]; saved: Set<string>; onToggleTopic: Props["onToggleTopic"] }) {
  const [openTopic, setOpenTopic] = useState<string | null>(null);
  return <section className="learn-card case-topics-card"><SectionHeader icon={<BookOpen size={18} />} title="Case-linked Topics" subtitle="Key learning topics from this case. Review high-yield concepts and related findings." />
    <div className="learn-topic-list">{topics.map((topic, index) => { const expanded = openTopic === topic.id; const description = topic.imagingPearls[0] ?? topic.associations[0]?.finding ?? null;
      return <article className="learn-topic" key={topic.id}><div className="learn-number">{index + 1}</div><div className="learn-topic-copy"><h3>{normalizeTechnicalNames(topic.title)}</h3>{description && <p>{description}</p>}{expanded && <div className="topic-expanded">{topic.mimics.length > 0 && <p><strong>Important mimics:</strong> {topic.mimics.join("; ")}</p>}{topic.managementImplications.length > 0 && <p><strong>Management relevance:</strong> {topic.managementImplications.join("; ")}</p>}</div>}</div>
        <div className="learn-row-actions"><button className="secondary-button" type="button" aria-expanded={expanded} onClick={() => { if (!expanded) trackInteraction("learn_open", undefined, topic.topicKey); setOpenTopic(expanded ? null : topic.id); }}>Show details <ChevronDown size={14} /></button><Link className="secondary-button" href={`/revisions?tab=learn&topic=${encodeURIComponent(topic.topicKey)}`}>Open topic</Link><SaveButton isSaved={saved.has(topic.topicKey)} title={normalizeTechnicalNames(topic.title)} onToggle={() => onToggleTopic(topic)} /></div></article>; })}</div></section>;
}

function SuggestedReading({ resources, saved, onToggleArticle }: { resources: SuggestedReadingResource[]; saved: Set<string>; onToggleArticle: Props["onToggleArticle"] }) {
  const groups = [...new Map(resources.filter(resource => resource.matchedTopicKey).map(resource => [resource.matchedTopicKey!, { key: resource.matchedTopicKey!, title: resource.matchedTopicTitle ?? "Related reading" }])).values()];
  return <section className="learn-card suggested-reading-card"><SectionHeader icon={<BookOpen size={18} />} title="Suggested Reading" subtitle="Curated articles and references for deeper learning." />
    {resources.length ? <div className="reading-list">{groups.map(group => <section className="reading-topic-group" key={group.key} aria-label={`Reading for ${group.title}`}><h3>{group.title}</h3>{resources.filter(resource => resource.matchedTopicKey === group.key).map(resource => <ReadingRow key={`${group.key}-${resource.source}-${resource.id}`} resource={resource} saved={saved} onToggleArticle={onToggleArticle} />)}</section>)}</div> : <div className="learn-empty compact">No matching reading found for this case.</div>}</section>;
}

function ReadingRow({ resource, saved, onToggleArticle }: { resource: SuggestedReadingResource; saved: Set<string>; onToggleArticle: Props["onToggleArticle"] }) {
  const [expanded, setExpanded] = useState(false);
  const abstractId = useId();
  const [mappingStatus, setMappingStatus] = useState<"candidate" | "verified" | "rejected" | undefined>(resource.radiopaediaStatus);
  const [url, setUrl] = useState(resource.url);
  const [hidden, setHidden] = useState(false);
  const [mappingBusy, setMappingBusy] = useState(false);
  const isRadiopaedia = resource.source === "radiopaedia";
  const toggleExpanded = () => setExpanded(current => !current);
  async function updateMapping(action: "verify" | "reject" | "edit") {
    if (!resource.radiopaediaMappingId || mappingBusy) return;
    const corrected = action === "edit" ? window.prompt("Enter the correct Radiopaedia article URL:", url) : null;
    if (action === "edit" && !corrected) return;
    setMappingBusy(true);
    try {
      const response = await fetch("/api/radiopaedia-mappings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, mappingId: resource.radiopaediaMappingId, ...(corrected ? { url: corrected } : {}) }) });
      if (!response.ok) throw new Error("Mapping update failed");
      const result = await response.json() as { mapping: { radiopaedia_url: string; status: "candidate" | "verified" | "rejected" } };
      setUrl(result.mapping.radiopaedia_url); setMappingStatus(result.mapping.status);
      if (result.mapping.status === "rejected") setHidden(true);
    } finally { setMappingBusy(false); }
  }
  if (hidden) return null;
  return <article className={`reading-row ${expanded ? "expanded" : ""}`}><div className={`source-badge ${resource.source}`}>{resource.sourceLabel}</div><div className="reading-copy"><div className="reading-title-line"><h3>{normalizeTechnicalNames(resource.title)}</h3>{isRadiopaedia && mappingStatus === "verified" && <small className="verified-marker"><CheckCircle2 size={12} /> Verified</small>}{isRadiopaedia && mappingStatus === "candidate" && <small className="candidate-marker">Unverified</small>}</div>{resource.publicationYear && <span className="reading-year">{resource.publicationYear}</span>}{isRadiopaedia && <p>{resource.summary}</p>}{expanded && !isRadiopaedia && <div id={abstractId} className="reading-abstract"><p>{resource.abstractExcerpt ?? "No abstract excerpt is available for this reference."}</p></div>}</div>
    <div className="reading-actions">{!isRadiopaedia && <button type="button" className="secondary-button" aria-expanded={expanded} aria-controls={abstractId} onClick={toggleExpanded}>{expanded ? "Hide abstract" : "Preview abstract"}<ChevronDown size={14}/></button>}<a className="secondary-button" href={url} target="_blank" rel="noreferrer">Open article <ExternalLink size={14} /></a><SaveButton isSaved={saved.has(articleKey(resource))} title={normalizeTechnicalNames(resource.title)} onToggle={() => onToggleArticle({ ...resource, url })} />{isRadiopaedia && resource.canManageMapping && mappingStatus === "candidate" && <div className="mapping-actions"><button className="secondary-button" type="button" disabled={mappingBusy} onClick={() => void updateMapping("verify")}>Verify</button><button className="secondary-button" type="button" disabled={mappingBusy} onClick={() => void updateMapping("edit")}>Edit</button><button className="secondary-button danger-text" type="button" disabled={mappingBusy} onClick={() => void updateMapping("reject")}>Reject</button></div>}</div></article>;
}

function SaveButton({ isSaved, title, onToggle }: { isSaved: boolean; title: string; onToggle: () => void }) {
  const resources = useOptionalSavedResources();
  return <button className="secondary-button" type="button" disabled={isSaved || (resources !== null && (resources.status !== 'ready' || resources.pending.size > 0))} aria-label={`${isSaved ? "Saved" : "Save"} ${title}`} onClick={onToggle}>{isSaved ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}{isSaved ? "Saved" : "Save"}</button>;
}

function CommonAssociations({ topics }: { topics: LearnTopic[] }) {
  const associations = topics.filter((topic) => topic.associations.length);
  const [openId, setOpenId] = useState<string | null>(associations[0]?.id ?? null);
  return <section className="learn-card associations-card"><SectionHeader icon={<Network size={18} />} title="Common Associations" subtitle="Related findings to actively look for, with quick teaching points." />
    {associations.length ? <div className="common-association-list">{associations.map((topic, index) => { const expanded = openId === topic.id; return <article className="association-row" key={topic.id}><button type="button" className="association-toggle" aria-expanded={expanded} onClick={() => setOpenId(expanded ? null : topic.id)}><span className="learn-number">{index + 1}</span><span>{normalizeTechnicalNames(topic.title)}</span><ChevronDown size={16} /></button>{expanded && <div className="association-detail"><ul>{topic.associations.map((association, itemIndex) => <li key={itemIndex}><span className={`association-state ${association.status}`} aria-hidden="true" /><span>{association.finding}</span><small>{statusLabel(association.status)}</small></li>)}</ul>{topic.imagingPearls[1] && <p><strong>Teaching point:</strong> {topic.imagingPearls[1]}</p>}</div>}</article>; })}</div> : <div className="learn-empty compact">No associated findings available for this case.</div>}</section>;
}

function BoardPearl({ topics, resources }: { topics: LearnTopic[]; resources: SuggestedReadingResource[] }) {
  const topic = topics.find((item) => item.boardPearl);
  const radiographics = resources.filter(resource => resource.source === "radiographics");
  return <section className="learn-card board-pearl-card"><SectionHeader icon={<GraduationCap size={18} />} title="Board Pearl" subtitle="A concise high-yield teaching point." />
    {topic?.boardPearl ? <div className="board-pearl-content"><div className="board-pearl-statement"><Lightbulb size={18} aria-hidden="true" /><p><strong>{normalizeTechnicalNames(topic.title)}:</strong> {topic.boardPearl}</p></div>{radiographics.length > 0 && <div className="board-links" aria-label="Related reading">{radiographics.slice(0, 2).map((resource) => <a key={resource.id} href={resource.url} target="_blank" rel="noreferrer">{normalizeTechnicalNames(resource.title)}<ExternalLink size={12} /></a>)}</div>}</div> : <div className="learn-empty compact">No Board Pearl is available for this case.</div>}</section>;
}

function SearchResults({ topics, resources, savedArticles, onToggleArticle, query }: { topics: LearnTopic[]; resources: SuggestedReadingResource[]; savedArticles: Set<string>; onToggleArticle: Props["onToggleArticle"]; query: string }) {
  return <section className="learn-card search-results-card"><SectionHeader icon={<Search size={18} />} title={`Results for “${query.trim()}”`} subtitle="Matching case-linked topics and RadioGraphics reading." />
    {topics.length > 0 && <div className="search-topic-results">{topics.map((topic) => <div key={topic.id}><strong>{normalizeTechnicalNames(topic.title)}</strong>{topic.imagingPearls[0] && <p>{topic.imagingPearls[0]}</p>}</div>)}</div>}
    {resources.length > 0 && <div className="reading-list">{resources.map((resource) => <ReadingRow key={resource.id} resource={resource} saved={savedArticles} onToggleArticle={onToggleArticle} />)}</div>}
    {!topics.length && !resources.length && <div className="learn-empty">No matching topics or articles found.</div>}</section>;
}

function statusLabel(status: string) { if (status === "reported_present") return "Present"; if (status === "reported_absent") return "Not seen"; return "Consider"; }
function articleKey(resource: SuggestedReadingResource) { return `${resource.source}:${resource.id}`; }
