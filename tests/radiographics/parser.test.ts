import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseArticleMetadata, parseTop10Category, parseTop10Index } from "../../lib/radiographics/parser";

const fixture = (name: string) => readFile(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

test("discovers and deduplicates RG TEAM source pages", async () => {
  const pages = parseTop10Index(await fixture("index.html"), "https://pubs.rsna.org/page/radiographics/rgteam/top10Home");
  assert.deepEqual(pages.map((page) => page.url), ["https://pubs.rsna.org/page/radiographics/rgteam/top10_gastrointestinal", "https://pubs.rsna.org/page/radiographics/rgteam/top10_thoracic"]);
});

test("extracts article cards and preserves list provenance", async () => {
  const entries = parseTop10Category(await fixture("category.html"), { label: "Gastrointestinal", url: "https://pubs.rsna.org/page/radiographics/rgteam/top10_gastrointestinal" });
  assert.equal(entries.length, 2);
  assert.equal(entries[0].sourceListLabel, "Resident Year 1 - Basic");
  assert.equal(entries[1].sourceListLabel, "Fellows");
  assert.equal(entries[0].articleUrl, "https://pubs.rsna.org/doi/10.1148/rg.2024240012");
});

test("parses public citation metadata", async () => {
  const article = parseArticleMetadata(await fixture("article.html"), "https://pubs.rsna.org/doi/10.1148/rg.2024230099");
  assert.equal(article.title, "HCC & Portal Venous Invasion");
  assert.equal(article.doi, "10.1148/rg.2024230099");
  assert.equal(article.publicationDate, "2024-07-01");
  assert.deepEqual(article.authors, ["Alex A. Author", "Bela B. Author"]);
  assert.deepEqual(article.keywords, ["HCC", "portal vein", "MRI"]);
});
