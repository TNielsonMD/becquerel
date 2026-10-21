import "server-only";
import { authenticationQuery, checkAuthenticationCancellation } from "@/lib/auth/cancellation";

import type { LearnTopic, SuggestedReadingResource } from "@/lib/types";
import { radiographicsDb } from "@/lib/radiographics/database";
import { searchRadiographicsArticles } from "@/lib/radiographics/search";
import { normalizeKey } from "@/lib/radiographics/normalize";
import { resolveRadiopaediaMappings } from "@/lib/radiopaedia/topicMapping";
import { normalizeRadiopaediaTopic } from "@/lib/radiopaedia/normalize";
import { traceStage, traceStageSync } from "@/lib/latency/trace";

const articleSaveKey = (id: string) => `radiographics_article_${id.replaceAll("-", "_")}`;
const referenceSaveKey = (source: string, url: string) => `reading_${source}_${normalizeKey(new URL(url).pathname).slice(0, 72)}`;

export async function getSuggestedReading(topics: LearnTopic[], limitPerTopic = 3, canManageMappings = false, signal?: AbortSignal): Promise<SuggestedReadingResource[]> {
  checkAuthenticationCancellation(signal);
  const outstanding: Promise<unknown>[] = [];
  const fallback = existingReferences(topics);
  try {
    const db = radiographicsDb();
    const { count, error } = await traceStage("learn.suggested_reading.catalog_check", "database", () => authenticationQuery(db.from("radiographics_articles").select("id", { count: "exact", head: true }).eq("enrichment_status", "complete").eq("embedding_status", "complete"), signal), { operation: "count", table: "radiographics_articles" });
    checkAuthenticationCancellation(signal);
    const mappingPromise = resolveRadiopaediaMappings(topics, signal).catch(() => { checkAuthenticationCancellation(signal); return new Map(); });
    outstanding.push(mappingPromise);
    void mappingPromise.catch(() => {});
    if (error || !count) return withRadiopaedia(topics, fallback, await mappingPromise, canManageMappings);
    const perTopic = await traceStage("radiographics.per_topic_searches", "retrieval", () => {
      const searches = topics.map(async topic => ({ topic, articles: await searchRadiographicsArticles({ query: topic.title, concepts: [topic.topicKey], limit: Math.max(1, Math.min(limitPerTopic, 3)) }, signal) }));
      outstanding.push(...searches);
      return signal ? Promise.allSettled(searches).then(results => {
        checkAuthenticationCancellation(signal);
        const failure = results.find(result => result.status === "rejected");
        if (failure?.status === "rejected") throw failure.reason;
        return results.map(result => (result as PromiseFulfilledResult<Awaited<typeof searches[number]>>).value);
      }) : Promise.all(searches);
    }, { concurrency: "parallel", itemCount: topics.length });
    checkAuthenticationCancellation(signal);
    const abstracts = await traceStage("radiographics.abstract_retrieval", "database", () => abstractExcerpts(db, perTopic.flatMap(result => result.articles.map(article => article.articleId)), signal), { operation: "select", table: "radiographics_articles" });
    const used = new Set<string>();
    const radiographics = perTopic.flatMap(({ topic, articles }) => articles.flatMap((article): SuggestedReadingResource[] => {
      if (used.has(article.articleId)) return [];
      used.add(article.articleId);
      return [{ id: article.articleId, saveKey: articleSaveKey(article.articleId), source: "radiographics", sourceLabel: "RadioGraphics",
        title: article.title, summary: article.summary, abstractExcerpt: abstracts.get(article.articleId) ?? null, publicationYear: article.publicationDate ? Number(article.publicationDate.slice(0, 4)) : null,
        url: article.rsnaUrl, matchedTopicKey: topic.topicKey, matchedTopicTitle: topic.title }];
    }));
    const mappings = await mappingPromise;
    checkAuthenticationCancellation(signal);
    return traceStageSync("learn.suggested_reading.mapping", "server", () => withRadiopaedia(topics, deduplicate([...radiographics, ...fallback]), mappings, canManageMappings));
  } catch {
    checkAuthenticationCancellation(signal);
    try { return withRadiopaedia(topics, fallback, await resolveRadiopaediaMappings(topics, signal), canManageMappings); }
    catch { checkAuthenticationCancellation(signal); return fallback; }
  } finally {
    // Drain started siblings before request accounting or transport mocks are released.
    if (signal) await Promise.allSettled(outstanding);
  }
}

export async function searchRadiographicsReading(query: string, limit = 6, signal?: AbortSignal): Promise<SuggestedReadingResource[]> {
  checkAuthenticationCancellation(signal);
  try {
    const db = radiographicsDb();
    const { count, error } = await authenticationQuery(db.from("radiographics_articles").select("id", { count: "exact", head: true }).eq("enrichment_status", "complete").eq("embedding_status", "complete"), signal);
    checkAuthenticationCancellation(signal);
    if (error || !count) return [];
    const articles = await searchRadiographicsArticles({ query, concepts: query.split(/\s+/).filter(Boolean), limit }, signal);
    const abstracts = await abstractExcerpts(db, articles.map(article => article.articleId), signal);
    checkAuthenticationCancellation(signal);
    return articles.map((article) => ({ id: article.articleId, saveKey: articleSaveKey(article.articleId), source: "radiographics", sourceLabel: "RadioGraphics",
      title: article.title, summary: article.summary, abstractExcerpt: abstracts.get(article.articleId) ?? null, publicationYear: article.publicationDate ? Number(article.publicationDate.slice(0, 4)) : null, url: article.rsnaUrl, matchedTopicKey: null, matchedTopicTitle: null }));
  } catch { checkAuthenticationCancellation(signal); return []; }
}

function existingReferences(topics: LearnTopic[]): SuggestedReadingResource[] {
  return deduplicate(topics.flatMap((topic) => topic.references.filter(reference => reference.source !== "radiopaedia").map((reference) => ({
    id: `${reference.source}:${normalizeKey(reference.url)}`, saveKey: referenceSaveKey(reference.source, reference.url),
    source: reference.source, sourceLabel: reference.source === "radiopaedia" ? "Radiopaedia" : "RadioGraphics",
    title: reference.title, summary: null, abstractExcerpt: null, publicationYear: null, url: reference.url, matchedTopicKey: topic.topicKey, matchedTopicTitle: topic.title,
  }))));
}

function withRadiopaedia(topics: LearnTopic[], resources: SuggestedReadingResource[], mappings: Map<string, import("@/lib/types").RadiopaediaMapping>, canManageMappings: boolean) {
  const byTopic = new Map(topics.map(topic => [topic.topicKey, [] as SuggestedReadingResource[]]));
  for (const resource of resources) if (resource.matchedTopicKey && byTopic.has(resource.matchedTopicKey)) byTopic.get(resource.matchedTopicKey)!.push(resource);
  return topics.flatMap(topic => {
    const mapping = mappings.get(normalizeRadiopaediaTopic(topic.title));
    const radiopaedia: SuggestedReadingResource[] = !mapping || mapping.status === "rejected" ? [] : [{
      id: mapping.id, saveKey: `radiopaedia_mapping_${mapping.id.replaceAll("-", "_")}`, source: "radiopaedia", sourceLabel: "Radiopaedia",
      title: topic.title, summary: "Quick reference for this Case-linked Topic.", abstractExcerpt: null, publicationYear: null, url: mapping.radiopaedia_url,
      matchedTopicKey: topic.topicKey, matchedTopicTitle: topic.title, radiopaediaMappingId: mapping.id, radiopaediaStatus: mapping.status, canManageMapping: canManageMappings,
    }];
    return [...radiopaedia, ...(byTopic.get(topic.topicKey) ?? [])];
  });
}

async function abstractExcerpts(db: ReturnType<typeof radiographicsDb>, articleIds: string[], signal?: AbortSignal) {
  checkAuthenticationCancellation(signal);
  if (!articleIds.length) return new Map<string, string>();
  const { data, error } = await authenticationQuery(db.from("radiographics_articles").select("id,abstract").in("id", articleIds), signal);
  checkAuthenticationCancellation(signal);
  if (error) return new Map<string, string>();
  return new Map((data ?? []).flatMap(row => row.abstract ? [[row.id, excerpt(row.abstract)] as const] : []));
}

function excerpt(abstract: string, maximum = 420) {
  const clean = abstract.replace(/\s+/g, " ").trim();
  if (clean.length <= maximum) return clean;
  const boundary = clean.lastIndexOf(" ", maximum);
  return `${clean.slice(0, boundary > 280 ? boundary : maximum).trimEnd()}…`;
}

function deduplicate(resources: SuggestedReadingResource[]) {
  return [...new Map(resources.map((resource) => [resource.url, resource])).values()];
}
