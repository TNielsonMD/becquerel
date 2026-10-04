import type { ArticleMetadata, SourceEntry, SourcePage } from "./types";
import { normalizeDoi, normalizeRsnaUrl, textContent } from "./normalize";

function attrs(value: string) {
  const out: Record<string, string> = {};
  for (const match of value.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) out[match[1].toLowerCase()] = match[2] ?? match[3] ?? "";
  return out;
}

export function parseTop10Index(html: string, pageUrl: string): SourcePage[] {
  const pages = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].flatMap((match) => {
    const href = attrs(match[1]).href;
    if (!href || !/\/page\/radiographics\/rgteam\/top10_[a-z0-9_-]+/i.test(href)) return [];
    return [{ label: textContent(match[2]), url: normalizeRsnaUrl(href, pageUrl) }];
  });
  return [...new Map(pages.filter((p) => p.label).map((p) => [p.url, p])).values()];
}

export function parseTop10Category(html: string, page: SourcePage): SourceEntry[] {
  const tokens = [...html.matchAll(/<(h2|h3)\b[^>]*>([\s\S]*?)<\/\1>/gi)];
  let listLabel: string | null = null;
  let position = 0;
  const entries: SourceEntry[] = [];
  for (const token of tokens) {
    const tag = token[1].toLowerCase();
    const body = token[2];
    const label = textContent(body);
    if (tag === "h2") { listLabel = label || null; continue; }
    const link = body.match(/<a\b([^>]*)>([\s\S]*?)<\/a>/i);
    if (!link) continue;
    const href = attrs(link[1]).href;
    if (!href || !/(?:\/doi\/(?:abs|full|epdf)?\/?|\/doi\/)[^?#]+/i.test(href)) continue;
    const title = textContent(link[2]);
    if (!title) continue;
    entries.push({ sourceCollection: "RG TEAM Top 10", sourceSubspecialty: page.label, sourceListLabel: listLabel,
      sourcePageUrl: page.url, articleUrl: normalizeRsnaUrl(href, page.url), title, position: ++position });
  }
  return [...new Map(entries.map((entry) => [`${entry.articleUrl}|${entry.sourceListLabel ?? ""}`, entry])).values()];
}

function metaValues(html: string) {
  const values = new Map<string, string[]>();
  for (const match of html.matchAll(/<meta\b([^>]*)>/gi)) {
    const a = attrs(match[1]); const key = (a.name || a.property || "").toLowerCase();
    if (!key || !a.content) continue;
    values.set(key, [...(values.get(key) ?? []), textContent(a.content)]);
  }
  return values;
}

export function parseArticleMetadata(html: string, fallbackUrl: string, fallbackTitle = ""): ArticleMetadata {
  const meta = metaValues(html); const first = (...keys: string[]) => keys.flatMap((k) => meta.get(k) ?? [])[0] || null;
  const all = (...keys: string[]) => keys.flatMap((k) => meta.get(k) ?? []).filter(Boolean);
  const dateRaw = first("citation_publication_date", "dc.date", "article:published_time");
  const parsedDate = dateRaw && !Number.isNaN(Date.parse(dateRaw)) ? new Date(dateRaw).toISOString().slice(0, 10) : null;
  const doi = normalizeDoi(first("citation_doi", "dc.identifier", "dc.source"));
  const canonical = first("citation_fulltext_html_url", "og:url") || fallbackUrl;
  const abstract = first("citation_abstract", "dc.description", "description");
  const keywords = all("citation_keywords", "keywords").flatMap((v) => v.split(/[;,]/)).map((v) => v.trim()).filter(Boolean);
  return {
    title: first("citation_title", "dc.title", "og:title") || fallbackTitle,
    journal: first("citation_journal_title") || "RadioGraphics",
    authors: all("citation_author", "dc.creator"), publicationDate: parsedDate,
    publicationYear: parsedDate ? Number(parsedDate.slice(0, 4)) : null,
    volume: first("citation_volume"), issue: first("citation_issue"),
    pages: first("citation_firstpage") && first("citation_lastpage") ? `${first("citation_firstpage")}-${first("citation_lastpage")}` : first("citation_firstpage"),
    doi, rsnaUrl: normalizeRsnaUrl(canonical), abstract, keywords: [...new Set(keywords)], metadataSource: "rsna",
    rawMetadata: Object.fromEntries(meta),
  };
}
