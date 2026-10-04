import { readFile } from "node:fs/promises";
import { z } from "zod";
import { normalizeDoi, normalizeRsnaUrl } from "./normalize";
import type { ArticleMetadata, SourceEntry, SourcePage } from "./types";

export const RADIOGRAPHICS_SEED_MANIFEST_VERSION = "radiographics-seed-v1";
export const RADIOGRAPHICS_AUTHORITATIVE_MANIFEST_VERSION = "1.0.0";

const SeedArticleSchema = z.object({
  title: z.string().min(2),
  rsnaUrl: z.string().url(),
  sourceSubspecialty: z.string().min(2),
  sourceListLabel: z.string().min(1).nullable().optional(),
  sourcePageUrl: z.string().url().optional(),
  doi: z.string().nullable().optional(),
  authors: z.array(z.string().min(1)).optional(),
  publicationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  volume: z.string().nullable().optional(),
  issue: z.string().nullable().optional(),
  pages: z.string().nullable().optional(),
  abstract: z.string().min(20).nullable().optional(),
  keywords: z.array(z.string().min(1)).optional(),
}).strict();

export const RadiographicsSeedManifestSchema = z.object({
  version: z.literal(RADIOGRAPHICS_SEED_MANIFEST_VERSION),
  sourceCollection: z.literal("RG TEAM Top 10").default("RG TEAM Top 10"),
  articles: z.array(SeedArticleSchema).min(1),
}).strict();

export type RadiographicsSeedManifest = z.infer<typeof RadiographicsSeedManifestSchema>;

const AuthoritativeArticleSchema = z.object({
  doi: z.string().min(6), title: z.string().min(2), publication_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  rsna_url: z.string().url(), source_collection: z.literal("RG TEAM Top 10"), abstract: z.string().nullable(),
  abstract_source: z.string().nullable(), metadata_resolution_status: z.string(),
}).strict();
const AuthoritativeEntrySchema = z.object({
  source_entry_key: z.string().min(8), doi: z.string().min(6), title: z.string().min(2),
  publication_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), rsna_url: z.string().url(),
  source_collection: z.literal("RG TEAM Top 10"), source_subspecialty: z.string().min(2),
  source_list_label: z.string().min(1), source_page_url: z.string().url(),
}).strict();
const AuthoritativePageSchema = z.object({
  subspecialty: z.string().min(2), source_page_url: z.string().url(), source_entry_count: z.number().int().nonnegative(), uploaded_filename: z.string().min(1),
}).strict();
export const AuthoritativeRadiographicsManifestSchema = z.object({
  schema_version: z.literal(RADIOGRAPHICS_AUTHORITATIVE_MANIFEST_VERSION), generated_date: z.string(),
  collection: z.literal("RadioGraphics RG TEAM Top 10"), purpose: z.string(), abstract_resolution: z.record(z.string(), z.unknown()),
  stats: z.object({ source_page_count: z.number().int(), source_entry_count: z.number().int(), unique_article_count: z.number().int(),
    duplicate_source_memberships: z.number().int(), articles_with_multiple_source_memberships: z.number().int(), entries_missing_title: z.literal(0),
    entries_missing_doi: z.literal(0), entries_missing_rsna_url: z.literal(0), entries_missing_publication_date: z.literal(0), entries_missing_source_list_label: z.literal(0) }).strict(),
  source_pages: z.array(AuthoritativePageSchema).min(1), articles: z.array(AuthoritativeArticleSchema).min(1), source_entries: z.array(AuthoritativeEntrySchema).min(1),
}).strict();

export async function loadRadiographicsSeedManifest(path: string) {
  const raw = JSON.parse(await readFile(path, "utf8"));
  if (raw.schema_version) return loadAuthoritative(raw);
  const parsed = RadiographicsSeedManifestSchema.parse(raw);
  const pages = new Map<string, SourcePage>();
  const entries: SourceEntry[] = [];
  const metadataByUrl = new Map<string, ArticleMetadata>();
  parsed.articles.forEach((article, index) => {
    if (new URL(article.rsnaUrl).hostname !== "pubs.rsna.org") throw new Error(`Manifest article ${index + 1} must use a pubs.rsna.org URL`);
    const rsnaUrl = normalizeRsnaUrl(article.rsnaUrl);
    if (article.sourcePageUrl && new URL(article.sourcePageUrl).hostname !== "pubs.rsna.org") throw new Error(`Manifest article ${index + 1} source page must use a pubs.rsna.org URL`);
    const sourcePageUrl = article.sourcePageUrl ? normalizeRsnaUrl(article.sourcePageUrl) : "https://pubs.rsna.org/page/radiographics/rgteam/top10Home";
    const doi = normalizeDoi(article.doi);
    if (article.doi && !doi) throw new Error(`Manifest article ${index + 1} has an invalid DOI`);
    const publicationYear = article.publicationDate ? Number(article.publicationDate.slice(0, 4)) : null;
    pages.set(`${sourcePageUrl}|${article.sourceSubspecialty}`, { label: article.sourceSubspecialty, url: sourcePageUrl });
    entries.push({ sourceCollection: "RG TEAM Top 10", sourceSubspecialty: article.sourceSubspecialty,
      sourceListLabel: article.sourceListLabel ?? null, sourcePageUrl, articleUrl: rsnaUrl, title: article.title, position: index + 1 });
    const candidate: ArticleMetadata = { title: article.title, journal: "RadioGraphics", authors: article.authors ?? [],
      publicationDate: article.publicationDate ?? null, publicationYear, volume: article.volume ?? null, issue: article.issue ?? null,
      pages: article.pages ?? null, doi, rsnaUrl, abstract: article.abstract ?? null, keywords: article.keywords ?? [],
      metadataSource: "rsna", rawMetadata: { seedManifestVersion: parsed.version, trustedLocalManifest: true } };
    const existing = metadataByUrl.get(rsnaUrl);
    metadataByUrl.set(rsnaUrl, existing ? { ...candidate, title: existing.title || candidate.title,
      authors: existing.authors.length ? existing.authors : candidate.authors,
      publicationDate: existing.publicationDate ?? candidate.publicationDate, publicationYear: existing.publicationYear ?? candidate.publicationYear,
      volume: existing.volume ?? candidate.volume, issue: existing.issue ?? candidate.issue, pages: existing.pages ?? candidate.pages,
      doi: existing.doi ?? candidate.doi, abstract: existing.abstract ?? candidate.abstract,
      keywords: existing.keywords.length ? existing.keywords : candidate.keywords } : candidate);
  });
  const uniqueEntries = [...new Map(entries.map((entry) => [`${entry.articleUrl}|${entry.sourcePageUrl}|${entry.sourceListLabel ?? ""}`, entry])).values()];
  const byPage = new Map<string, SourceEntry[]>();
  for (const entry of uniqueEntries) {
    const groupKey = `${entry.sourcePageUrl}|${entry.sourceSubspecialty}`;
    byPage.set(groupKey, [...(byPage.get(groupKey) ?? []), entry]);
  }
  return { pages: [...pages.values()], byPage, entries: uniqueEntries, metadataByUrl,
    uniqueArticles: new Set(uniqueEntries.map((entry) => entry.articleUrl)).size };
}

function loadAuthoritative(raw: unknown) {
  const parsed = AuthoritativeRadiographicsManifestSchema.parse(raw);
  if (parsed.source_pages.length !== parsed.stats.source_page_count || parsed.source_entries.length !== parsed.stats.source_entry_count || parsed.articles.length !== parsed.stats.unique_article_count) {
    throw new Error("Manifest declared counts do not match its arrays");
  }
  const articles = new Map<string, ArticleMetadata>();
  for (const [index, article] of parsed.articles.entries()) {
    const doi = normalizeDoi(article.doi); if (!doi) throw new Error(`Manifest article ${index + 1} has an invalid DOI`);
    if (new URL(article.rsna_url).hostname !== "pubs.rsna.org") throw new Error(`Manifest article ${index + 1} must use a pubs.rsna.org URL`);
    if (articles.has(doi)) throw new Error(`Manifest has duplicate article DOI ${doi}`);
    articles.set(doi, { title: article.title, journal: "RadioGraphics", authors: [], publicationDate: article.publication_date,
      publicationYear: Number(article.publication_date.slice(0, 4)), volume: null, issue: null, pages: null, doi,
      rsnaUrl: normalizeRsnaUrl(article.rsna_url), abstract: article.abstract, keywords: [], metadataSource: "rsna",
      rawMetadata: { seedManifestVersion: parsed.schema_version, trustedLocalManifest: true, abstractSource: article.abstract_source,
        metadataResolutionStatus: article.metadata_resolution_status } });
  }
  const entries: SourceEntry[] = parsed.source_entries.map((entry, index) => {
    const doi = normalizeDoi(entry.doi); const metadata = doi ? articles.get(doi) : undefined;
    if (!doi || !metadata) throw new Error(`Manifest source entry ${index + 1} references an unknown/invalid DOI`);
    if (new URL(entry.rsna_url).hostname !== "pubs.rsna.org" || new URL(entry.source_page_url).hostname !== "pubs.rsna.org") throw new Error(`Manifest source entry ${index + 1} must use pubs.rsna.org URLs`);
    if (metadata.title !== entry.title || metadata.publicationDate !== entry.publication_date || metadata.rsnaUrl !== normalizeRsnaUrl(entry.rsna_url)) throw new Error(`Manifest source entry ${index + 1} disagrees with its article record`);
    return { sourceEntryKey: entry.source_entry_key, sourceCollection: entry.source_collection, sourceSubspecialty: entry.source_subspecialty,
      sourceListLabel: entry.source_list_label, sourcePageUrl: normalizeRsnaUrl(entry.source_page_url), articleUrl: metadata.rsnaUrl, title: entry.title, position: index + 1 };
  });
  const distinctMemberships = [...new Map(entries.map((entry) => [`${entry.articleUrl}|${entry.sourcePageUrl}|${entry.sourceListLabel ?? ""}`, entry])).values()];
  const byPage = new Map<string, SourceEntry[]>();
  for (const entry of distinctMemberships) byPage.set(entry.sourcePageUrl, [...(byPage.get(entry.sourcePageUrl) ?? []), entry]);
  const pages = parsed.source_pages.map((page) => ({ label: page.subspecialty, url: normalizeRsnaUrl(page.source_page_url) }));
  const metadataByUrl = new Map([...articles.values()].map((metadata) => [metadata.rsnaUrl, metadata]));
  return { pages, byPage, entries: distinctMemberships, rawSourceEntryCount: entries.length, metadataByUrl, uniqueArticles: articles.size,
    integrity: parsed.stats };
}
