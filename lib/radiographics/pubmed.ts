import { fetchWithRetry } from "./http";
import { normalizeDoi } from "./normalize";
import type { ArticleMetadata } from "./types";

const decode = (text: string) => text.replace(/<[^>]+>/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(Number.parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/\s+/g, " ").trim();
const matches = (text: string, re: RegExp) => [...text.matchAll(re)].map((match) => match[1]);
const first = (text: string, tag: string) => decode(text.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i"))?.[1] ?? "");

export function parsePubmedXml(xml: string, expectedDoi: string) {
  const article = xml.match(/<PubmedArticle(?:\s[^>]*)?>([\s\S]*?)<\/PubmedArticle>/i)?.[1];
  if (!article) throw new Error("Malformed PubMed XML: no PubmedArticle");
  const doi = normalizeDoi(article.match(/<ArticleId[^>]*IdType=["']doi["'][^>]*>([\s\S]*?)<\/ArticleId>/i)?.[1]);
  if (!doi || doi !== normalizeDoi(expectedDoi)) throw new Error("PubMed DOI mismatch");
  const abstract = matches(article, /<AbstractText([^>]*)>([\s\S]*?)<\/AbstractText>/gi).map(() => "");
  const sections = [...article.matchAll(/<AbstractText([^>]*)>([\s\S]*?)<\/AbstractText>/gi)].map((m) => {
    const label = m[1].match(/Label=["']([^"']+)["']/i)?.[1]; const body = decode(m[2]); return label ? `${decode(label).toUpperCase()}: ${body}` : body;
  }).filter(Boolean);
  void abstract;
  const authors = [...article.matchAll(/<Author(?:\s[^>]*)?>([\s\S]*?)<\/Author>/gi)].map((m) => [first(m[1], "ForeName"), first(m[1], "LastName")].filter(Boolean).join(" ")).filter(Boolean);
  const year = first(article, "PubDate") ? Number(first(article, "Year") || first(article, "MedlineDate").slice(0, 4)) : null;
  return { doi, title: first(article, "ArticleTitle"), journal: first(article, "Title") || "RadioGraphics", authors,
    abstract: sections.join("\n\n") || null, volume: first(article, "Volume") || null, issue: first(article, "Issue") || null,
    pages: first(article, "MedlinePgn") || null, publicationYear: year && Number.isFinite(year) ? year : null };
}

let nextNcbiRequest = 0;
async function ncbi(url: string) {
  const interval = process.env.NCBI_API_KEY ? 110 : 350; const scheduled = Math.max(Date.now(), nextNcbiRequest); nextNcbiRequest = scheduled + interval;
  const wait = Math.max(0, scheduled - Date.now()); if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
  return fetchWithRetry(url, { headers: { Accept: "application/json, application/xml" } }, 3);
}

export async function addPubmedMetadata(seed: ArticleMetadata): Promise<{ metadata: ArticleMetadata; matched: boolean; abstract: boolean }> {
  if (!seed.doi) return { metadata: seed, matched: false, abstract: false };
  const common = `tool=becquerel_radiographics&email=${encodeURIComponent(process.env.NCBI_EMAIL || "metadata@becquerel.local")}${process.env.NCBI_API_KEY ? `&api_key=${encodeURIComponent(process.env.NCBI_API_KEY)}` : ""}`;
  const search = await ncbi(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=5&term=${encodeURIComponent(`"${seed.doi}"[AID]`)}&${common}`);
  const ids = ((await search.json()) as { esearchresult?: { idlist?: string[] } }).esearchresult?.idlist ?? [];
  if (!ids.length) return { metadata: seed, matched: false, abstract: false };
  const fetched = await ncbi(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&rettype=abstract&retmode=xml&id=${ids.join(",")}&${common}`);
  const parsed = parsePubmedXml(await fetched.text(), seed.doi);
  const metadata: ArticleMetadata = { ...seed, journal: parsed.journal || seed.journal, authors: parsed.authors.length ? parsed.authors : seed.authors,
    volume: parsed.volume || seed.volume, issue: parsed.issue || seed.issue, pages: parsed.pages || seed.pages, abstract: parsed.abstract || seed.abstract,
    metadataSource: "pubmed", rawMetadata: { ...seed.rawMetadata, pubmed: { pmid: ids[0], doi: parsed.doi }, abstractSource: parsed.abstract ? "pubmed" : seed.rawMetadata.abstractSource,
      metadataResolutionStatus: parsed.abstract ? "pubmed_complete" : "pubmed_metadata" } };
  return { metadata, matched: true, abstract: Boolean(parsed.abstract) };
}
