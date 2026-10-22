"use client";

import { resourceLink } from '@/lib/security/resource-link';
import { useSavedResources } from "@/lib/library/use-saved-resources";
import type { SavedTopicRow, SavedArticleRow } from "@/lib/library/browser-state";
export type { SavedTopicRow, SavedArticleRow } from "@/lib/library/browser-state";
import { normalizeTechnicalNames } from '@/lib/ui/editorial';
import { useState } from "react";
import { TopicLink } from "./PrivateNavigation";
import Link from "next/link";
import { ArrowLeft, BookOpen, Trash2, ExternalLink, FileText, RefreshCw } from "lucide-react";
import { Header } from "@/components/Header";
import { ProfileNavigation } from "@/components/ProfileNavigation";
import type { UserPreferences } from "@/lib/auth/authorized-user";

export function ProfileLibrary({ displayName, preferences, userId, enabled = true }: { displayName: string; preferences: UserPreferences; userId: string; enabled?: boolean }) {
  const resources = useSavedResources(userId, true, enabled);
  const { topics, articles, error } = resources;
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const visibleTopics = topics.filter(topic => `${normalizeTechnicalNames(topic.title)} ${topic.description}`.toLowerCase().includes(needle));
  const visibleArticles = articles.filter(article => { const joined = Array.isArray(article.radiographics_articles) ? article.radiographics_articles[0] : article.radiographics_articles; return [joined?.title, joined?.generated_summary, joined?.publication_year, article.external_title, article.external_summary, article.external_journal, article.external_publication_year, article.source_type].join(" ").toLowerCase().includes(needle); });
  const removeTopic = (topic: SavedTopicRow) => resources.mutate('topics', topic.topic_key, 'DELETE', { topicKey: topic.topic_key });
  const removeArticle = (article: SavedArticleRow) => resources.mutate('articles', `${article.source_type}:${article.source_id}`, 'DELETE', { sourceType: article.source_type, sourceId: article.source_id });

  return <main className="app-shell profile-shell" data-font-family={preferences.typography.fontFamily} data-font-size={preferences.typography.fontSize}>
    <Header page="profile" learnEnabled={preferences.learnEnabled && preferences.reviewMode === "full"} displayName={displayName} />
    <div className="profile-account-layout">
      <ProfileNavigation active="library" />
      <div className="profile-page library-page">
        <Link className="profile-back-link profile-return-link" href="/revisions"><ArrowLeft size={15} /> Return to app</Link>
        <div className="profile-heading"><div><h1>Library</h1><p>Review your saved learning topics and saved reading.</p></div></div>
        {error && <div className="library-error" role="alert">{error} <button type="button" onClick={() => void resources.retry()}><RefreshCw size={13} /> Retry</button></div>}
        {resources.status === 'loading' && <p role="status">Loading your library…</p>}
        {resources.status === 'ready' && <>
        <label className="library-search">Search Library<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Title, topic, source, or year"/></label>
        <section className="library-section" aria-labelledby="saved-topics-heading">
          <div className="library-section-heading"><div><h2 id="saved-topics-heading"><BookOpen size={17} /> Saved Topics</h2><p>Topics you saved from Learn or Becqi for later review.</p></div><span>{topics.length}</span></div>
          {visibleTopics.length ? <div className="library-grid">{visibleTopics.map(topic => <article className="library-card" key={topic.id}><span className="library-card-icon"><BookOpen size={18} /></span><div><h3>{normalizeTechnicalNames(topic.title)}</h3><p>{topic.description}</p></div><div className="library-card-actions"><TopicLink className="secondary-button" topicKey={topic.topic_key} userId={userId}>Open topic</TopicLink><button className="secondary-button danger-text" type="button" aria-label={`Remove ${normalizeTechnicalNames(topic.title)} from saved topics`} disabled={resources.pending.has(`topics:${topic.topic_key}`)} onClick={() => void removeTopic(topic)}><Trash2 size={14} /> Remove</button></div></article>)}</div> : <LibraryEmpty label={needle ? "No matching saved topics" : "No saved topics yet"} description="Save topics from Learn to build your personal radiology study library." />}
        </section>
        <section className="library-section" aria-labelledby="saved-articles-heading">
          <div className="library-section-heading"><div><h2 id="saved-articles-heading"><FileText size={17} /> Saved Articles</h2><p>Saved reading from Suggested Reading and related educational references.</p></div><span>{articles.length}</span></div>
          {visibleArticles.length ? <div className="library-grid">{visibleArticles.map(article => { const joined = Array.isArray(article.radiographics_articles) ? article.radiographics_articles[0] : article.radiographics_articles; const title = joined?.title ?? article.external_title ?? "Saved article"; const summary = joined?.generated_summary ?? article.external_summary; const year = joined?.publication_year ?? article.external_publication_year; const url = resourceLink(joined?.rsna_url ?? article.external_url, article.source_type, article.source_type === "paper" ? article.source_id : undefined); return <article className="library-card" key={article.id}><span className={`source-badge ${article.source_type}`}>{article.source_type === "radiographics" ? "RadioGraphics" : article.source_type === "radiopaedia" ? "Radiopaedia" : article.source_type === "paper" ? "PubMed" : "ACR"}</span><div><h3>{normalizeTechnicalNames(title)}</h3>{year && <small>{year}</small>}{summary && <ArticleSummary summary={summary}/>}{article.external_journal && <small>{article.external_journal}</small>}{article.external_doi && <small>DOI: {article.external_doi}</small>}</div><div className="library-card-actions">{url && <a className="secondary-button" href={url} target="_blank" rel="noopener noreferrer">Open article <ExternalLink size={14} /></a>}<button className="secondary-button danger-text" type="button" aria-label={`Remove ${title} from saved articles`} disabled={resources.pending.has(`articles:${article.source_type}:${article.source_id}`)} onClick={() => void removeArticle(article)}><Trash2 size={14} /> Remove</button></div></article>; })}</div> : <LibraryEmpty label={needle ? "No matching saved articles" : "No saved articles yet"} description="Save readings from Learn to build your personal reading list." />}
        </section>
        </>}
      </div>
    </div>
  </main>;
}

function LibraryEmpty({ label, description }: { label: string; description: string }) { return <div className="library-empty"><BookOpen size={22} /><strong>{label}</strong><p>{description}</p><Link className="secondary-button" href="/revisions?tab=learn">Go to Learn</Link></div>; }

function ArticleSummary({ summary }: { summary: string }) {
  const [expanded, setExpanded] = useState(false);
  const concise = summary.length > 220 ? `${summary.slice(0, 217).replace(/\s+\S*$/, '')}…` : summary;
  return <><p>{expanded ? summary : concise}</p>{summary.length > 220 && <button className="secondary-button summary-disclosure" type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? 'Show less' : 'Show full summary'}</button>}</>;
}
