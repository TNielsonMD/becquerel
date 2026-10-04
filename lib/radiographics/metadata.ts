import type { ArticleMetadata, MetadataResolution } from "./types";
import { normalizeDoi, normalizeRsnaUrl } from "./normalize";
import { fetchWithRetry } from "./http";
import { addPubmedMetadata } from "./pubmed";

type CrossrefWork = { title?: string[]; author?: Array<{ given?: string; family?: string }>; published?: { "date-parts"?: number[][] }; volume?: string; issue?: string; page?: string; DOI?: string; URL?: string; abstract?: string; subject?: string[]; "container-title"?: string[] };

export function cleanCrossrefAbstract(value?: string) { return value?.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim() || null; }

export function mergeCrossrefWork(metadata: ArticleMetadata, work: CrossrefWork): ArticleMetadata {
  const providerDoi = normalizeDoi(work.DOI); if (!providerDoi || providerDoi !== metadata.doi) throw new Error("Crossref DOI mismatch");
  const dateParts = work.published?.["date-parts"]?.[0] ?? [];
  const publicationDate = metadata.publicationDate || (dateParts.length ? `${dateParts[0]}-${String(dateParts[1] ?? 1).padStart(2, "0")}-${String(dateParts[2] ?? 1).padStart(2, "0")}` : null);
  const crossrefAbstract = cleanCrossrefAbstract(work.abstract); const abstract = metadata.abstract || crossrefAbstract;
  return { ...metadata, title: metadata.title, journal: metadata.journal || work["container-title"]?.[0] || "RadioGraphics",
    authors: metadata.authors.length ? metadata.authors : (work.author ?? []).map((a) => [a.given, a.family].filter(Boolean).join(" ")),
    publicationDate, publicationYear: publicationDate ? Number(publicationDate.slice(0, 4)) : null, volume: metadata.volume || work.volume || null,
    issue: metadata.issue || work.issue || null, pages: metadata.pages || work.page || null, rsnaUrl: metadata.rsnaUrl || normalizeRsnaUrl(work.URL || ""),
    abstract, keywords: metadata.keywords.length ? metadata.keywords : work.subject ?? [], metadataSource: metadata.metadataSource === "pubmed" ? "combined" : "crossref",
    rawMetadata: { ...metadata.rawMetadata, crossref: { DOI: work.DOI, subject: work.subject, published: work.published },
      abstractSource: metadata.abstract ? metadata.rawMetadata.abstractSource : crossrefAbstract ? "crossref" : null,
      metadataResolutionStatus: abstract ? (metadata.metadataSource === "pubmed" ? "pubmed_complete" : "crossref_complete") : "metadata_only" } };
}

export async function addCrossrefFallback(metadata: ArticleMetadata): Promise<ArticleMetadata> {
  if (!metadata.doi) return metadata;
  const needsFallback = !metadata.abstract || !metadata.authors.length || !metadata.publicationDate;
  if (!needsFallback) return metadata;
  try {
    const response = await fetchWithRetry(`https://api.crossref.org/works/${encodeURIComponent(metadata.doi)}`, { headers: { Accept: "application/json" } }, 2);
    const work = ((await response.json()) as { message: CrossrefWork }).message;
    return mergeCrossrefWork(metadata, work);
  } catch { return metadata; }
}

export async function resolveArticleMetadata(seed: ArticleMetadata): Promise<MetadataResolution> {
  let pubmed = { metadata: seed, matched: false, abstract: false };
  try { pubmed = await addPubmedMetadata(seed); } catch (error) {
    pubmed.metadata = { ...seed, rawMetadata: { ...seed.rawMetadata, pubmedError: error instanceof Error ? error.message.slice(0, 200) : "lookup failed" } };
  }
  const needsCrossref = !pubmed.metadata.abstract || !pubmed.metadata.authors.length || !pubmed.metadata.volume;
  const metadata = needsCrossref ? await addCrossrefFallback(pubmed.metadata) : pubmed.metadata;
  const abstractSource = metadata.rawMetadata.abstractSource;
  if (!metadata.abstract) metadata.rawMetadata = { ...metadata.rawMetadata, metadataResolutionStatus: "metadata_only", abstractSource: null };
  return { metadata, pubmedMatched: pubmed.matched, pubmedAbstract: pubmed.abstract, crossrefQueried: needsCrossref,
    crossrefAbstract: abstractSource === "crossref" };
}
