import test from "node:test";
import assert from "node:assert/strict";
import { cleanCrossrefAbstract, mergeCrossrefWork } from "../../lib/radiographics/metadata";
import { parsePubmedXml } from "../../lib/radiographics/pubmed";
import type { ArticleMetadata } from "../../lib/radiographics/types";

const seed: ArticleMetadata = { title: "Manifest title", journal: "RadioGraphics", authors: [], publicationDate: "2020-01-02", publicationYear: 2020,
  volume: null, issue: null, pages: null, doi: "10.1148/rg.1", rsnaUrl: "https://pubs.rsna.org/doi/10.1148/rg.1", abstract: null,
  keywords: [], metadataSource: "rsna", rawMetadata: { trustedLocalManifest: true } };
const xml = (abstract = '<AbstractText Label="Objective">First &amp; second.</AbstractText><AbstractText Label="Conclusion"><i>Useful</i> result.</AbstractText>', doi = "10.1148/rg.1") => `<?xml version="1.0"?><PubmedArticleSet><PubmedArticle><MedlineCitation><Article><Journal><ISSN>1234</ISSN><JournalIssue><Volume>40</Volume><Issue>2</Issue><PubDate><Year>2020</Year></PubDate></JournalIssue><Title>RadioGraphics</Title></Journal><ArticleTitle>Provider title</ArticleTitle><Pagination><MedlinePgn>1-9</MedlinePgn></Pagination><Abstract>${abstract}</Abstract><AuthorList><Author><LastName>Doe</LastName><ForeName>Jane</ForeName></Author></AuthorList></Article></MedlineCitation><PubmedData><ArticleIdList><ArticleId IdType="doi">${doi}</ArticleId></ArticleIdList></PubmedData></PubmedArticle></PubmedArticleSet>`;

test("parses exact DOI, authors, and structured PubMed abstract", () => {
  const result = parsePubmedXml(xml(), seed.doi!); assert.equal(result.doi, seed.doi); assert.deepEqual(result.authors, ["Jane Doe"]);
  assert.equal(result.abstract, "OBJECTIVE: First & second.\n\nCONCLUSION: Useful result.");
});
test("accepts PubMed metadata with no abstract", () => { assert.equal(parsePubmedXml(xml(""), seed.doi!).abstract, null); });
test("rejects a PubMed DOI mismatch", () => assert.throws(() => parsePubmedXml(xml(undefined, "10.1148/rg.2"), seed.doi!), /DOI mismatch/));
test("rejects malformed PubMed XML", () => assert.throws(() => parsePubmedXml("<broken>", seed.doi!), /Malformed/));
test("cleans Crossref JATS abstract markup", () => assert.equal(cleanCrossrefAbstract("<jats:p>A &amp; B</jats:p>"), "A & B"));
test("Crossref fallback preserves high-confidence manifest title and date", () => {
  const result = mergeCrossrefWork(seed, { DOI: seed.doi!, title: ["Inferior title"], published: { "date-parts": [[1999, 1, 1]] }, abstract: "<p>Fallback abstract</p>", author: [{ given: "A", family: "Reader" }] });
  assert.equal(result.title, seed.title); assert.equal(result.publicationDate, seed.publicationDate); assert.equal(result.abstract, "Fallback abstract"); assert.equal(result.metadataSource, "crossref");
});
test("Crossref rejects mismatched DOI", () => assert.throws(() => mergeCrossrefWork(seed, { DOI: "10.1148/rg.2" }), /DOI mismatch/));
test("PubMed abstract wins when Crossref also has one", () => {
  const withPubmed = { ...seed, abstract: "PubMed abstract", metadataSource: "pubmed" as const, rawMetadata: { abstractSource: "pubmed" } };
  const result = mergeCrossrefWork(withPubmed, { DOI: seed.doi!, abstract: "Crossref abstract" }); assert.equal(result.abstract, "PubMed abstract"); assert.equal(result.rawMetadata.abstractSource, "pubmed");
});
