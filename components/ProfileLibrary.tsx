"use client";

import { normalizeTechnicalNames } from '@/lib/ui/editorial';
import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, Trash2, ExternalLink, FileText, RefreshCw } from "lucide-react";
import { Header } from "@/components/Header";
import { ProfileNavigation } from "@/components/ProfileNavigation";
import type { UserPreferences } from "@/lib/auth/authorized-user";

export type SavedTopicRow = { id: string; topic_key: string; title: string; description: string; icon_key: string | null; source: string; saved_at: string };
type GlobalArticle = { id: string; title: string; generated_summary: string | null; publication_year: number | null; rsna_url: string };
export type SavedArticleRow = { id: string; source_type: "radiographics" | "radiopaedia" | "acr" | "paper"; source_id: string; external_title: string | null; external_summary: string | null; external_publication_year: number | null; external_url: string | null; external_doi?: string | null; external_journal?: string | null; created_at: string; radiographics_articles: GlobalArticle | GlobalArticle[] | null };

export function ProfileLibrary({ displayName, preferences, topics: initialTopics, articles: initialArticles, loadError = false }: { displayName: string; preferences: UserPreferences; topics: SavedTopicRow[]; articles: SavedArticleRow[]; loadError?: boolean }) {
  const [topics, setTopics] = useState(initialTopics);
  const [articles, setArticles] = useState(initialArticles);
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const visibleTopics = topics.filter(topic => `${normalizeTechnicalNames(topic.title)} ${topic.description}`.toLowerCase().includes(needle));
  const visibleArticles = articles.filter(article => { const joined = Array.isArray(article.radiographics_articles) ? article.radiographics_articles[0] : article.radiographics_articles; return [joined?.title, joined?.generated_summary, joined?.publication_year, article.external_title, article.external_summary, article.external_journal, article.external_publication_year, article.source_type].join(" ").toLowerCase().includes(needle); });
  const [error, setError] = useState(loadError ? "Unable to load your library." : "");

  async function removeTopic(topic: SavedTopicRow) {
    setError(""); setTopics(current => current.filter(item => item.id !== topic.id));
    const response = await fetch("/api/saved-topics", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ topicKey: topic.topic_key }) }).catch(() => null);
    if (!response?.ok) { setTopics(current => [topic, ...current]); setError("The topic could not be removed."); }
  }
  async function removeArticle(article: SavedArticleRow) {
    setError(""); setArticles(current => current.filter(item => item.id !== article.id));
    const response = await fetch("/api/saved-articles", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sourceType: article.source_type, sourceId: article.source_id }) }).catch(() => null);
    if (!response?.ok) { setArticles(current => [article, ...current]); setError("The article could not be removed."); }
  }

  return <main className="app-shell profile-shell" data-font-family={preferences.typography.fontFamily} data-font-size={preferences.typography.fontSize}>
    <Header page="profile" learnEnabled={preferences.learnEnabled && preferences.reviewMode === "full"} displayName={displayName} />
    <div className="profile-account-layout">
      <ProfileNavigation active="library" />
      <div className="profile-page library-page">
        <Link className="profile-back-link profile-return-link" href="/revisions"><ArrowLeft size={15} /> Return to app</Link>
        <div className="profile-heading"><div><h1>Library</h1><p>Review your saved learning topics and saved reading.</p></div></div>
        {error && <div className="library-error" role="alert">{error} <button type="button" onClick={() => window.location.reload()}><RefreshCw size={13} /> Retry</button></div>}
        <label className="library-search">Search Library<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Title, topic, source, or year"/></label>
        <section className="library-section" aria-labelledby="saved-topics-heading">
          <div className="library-section-heading"><div><h2 id="saved-topics-heading"><BookOpen size={17} /> Saved Topics</h2><p>Topics you saved from Learn or Becqi for later review.</p></div><span>{topics.length}</span></div>
          {visibleTopics.length ? <div className="library-grid">{visibleTopics.map(topic => <article className="library-card" key={topic.id}><span className="library-card-icon"><BookOpen size={18} /></span><div><h3>{normalizeTechnicalNames(topic.title)}</h3><p>{topic.description}</p></div><div className="library-card-actions"><Link className="secondary-button" href={`/revisions?tab=learn&topic=${encodeURIComponent(topic.topic_key)}`}>Open topic</Link><button className="secondary-button danger-text" type="button" aria-label={`Remove ${normalizeTechnicalNames(topic.title)} from saved topics`} onClick={() => void removeTopic(topic)}><Trash2 size={14} /> Remove</button></div></article>)}</div> : <LibraryEmpty label={needle ? "No matching saved topics" : "No saved topics yet"} description="Save topics from Learn to build your personal radiology study library." />}
        </section>
        <section className="library-section" aria-labelledby="saved-articles-heading">
          <div className="library-section-heading"><div><h2 id="saved-articles-heading"><FileText size={17} /> Saved Articles</h2><p>Saved reading from Suggested Reading and related educational references.</p></div><span>{articles.length}</span></div>
          {visibleArticles.length ? <div className="library-grid">{visibleArticles.map(article => { const joined = Array.isArray(article.radiographics_articles) ? article.radiographics_articles[0] : article.radiographics_articles; const title = joined?.title ?? article.external_title ?? "Saved article"; const summary = joined?.generated_summary ?? article.external_summary; const year = joined?.publication_year ?? article.external_publication_year; const url = joined?.rsna_url ?? article.external_url; return <article className="library-card" key={article.id}><span className={`source-badge ${article.source_type}`}>{article.source_type === "radiographics" ? "RadioGraphics" : article.source_type === "radiopaedia" ? "Radiopaedia" : article.source_type === "paper" ? "PubMed" : "ACR"}</span><div><h3>{normalizeTechnicalNames(title)}</h3>{year && <small>{year}</small>}{summary && <ArticleSummary summary={summary}/>}{article.external_journal && <small>{article.external_journal}</small>}{article.external_doi && <small>DOI: {article.external_doi}</small>}</div><div className="library-card-actions">{url && <a className="secondary-button" href={url} target="_blank" rel="noreferrer">Open article <ExternalLink size={14} /></a>}<button className="secondary-button danger-text" type="button" aria-label={`Remove ${title} from saved articles`} onClick={() => void removeArticle(article)}><Trash2 size={14} /> Remove</button></div></article>; })}</div> : <LibraryEmpty label={needle ? "No matching saved articles" : "No saved articles yet"} description="Save readings from Learn to build your personal reading list." />}
        </section>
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
