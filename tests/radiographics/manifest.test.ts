import test from "node:test";
import assert from "node:assert/strict";
import { writeFile, unlink } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { loadRadiographicsSeedManifest, RadiographicsSeedManifestSchema } from "../../lib/radiographics/manifest";
import { runRadiographicsIngestion } from "../../lib/radiographics/pipeline";

const path = fileURLToPath(new URL("./fixtures/seed-manifest.json", import.meta.url));

test("loads trusted manifest metadata without collapsing distinct provenance", async () => {
  const result = await loadRadiographicsSeedManifest(path);
  assert.equal(result.entries.length, 3);
  assert.equal(result.uniqueArticles, 2);
  assert.equal(result.pages.length, 2);
  const metadata = result.metadataByUrl.get("https://pubs.rsna.org/doi/10.1148/rg.2024230099");
  assert.equal(metadata?.doi, "10.1148/rg.2024230099");
  assert.match(metadata?.abstract ?? "", /portal venous tumor invasion/);
});

test("manifest dry run performs discovery without Supabase, OpenAI, or HTTP", async () => {
  const result = await runRadiographicsIngestion({ manifestPath: path, dryRun: true });
  assert.equal(result.discovery.uniqueArticles, 2);
  assert.equal(result.selected.length, 2);
});

test("authoritative manifest keeps one DOI article and every distinct membership", async () => {
  const result = await loadRadiographicsSeedManifest("data/radiographics/radiographics_rgteam_top10_manifest.json");
  assert.equal(result.uniqueArticles, 1102);
  assert.ok("rawSourceEntryCount" in result);
  assert.equal(result.rawSourceEntryCount, 1222);
  assert.equal(result.entries.length, 1218);
  const memberships = result.entries.filter((entry) => entry.articleUrl.endsWith("10.1148/rg.2016150254"));
  assert.ok(memberships.length >= 1);
});

test("rejects full-text fields", () => {
  const base = { version: "radiographics-seed-v1", sourceCollection: "RG TEAM Top 10", articles: [{ title: "Example article", rsnaUrl: "https://pubs.rsna.org/doi/10.1148/rg.1", sourceSubspecialty: "Thoracic" }] };
  assert.equal(RadiographicsSeedManifestSchema.safeParse({ ...base, articles: [{ ...base.articles[0], fullText: "copyrighted text" }] }).success, false);
});

test("rejects untrusted article hosts", async () => {
  const temporary = "/tmp/radiographics-untrusted-seed.json";
  await writeFile(temporary, JSON.stringify({ version: "radiographics-seed-v1", articles: [{ title: "Example article", rsnaUrl: "https://example.com/doi/10.1148/rg.1", sourceSubspecialty: "Thoracic" }] }));
  await assert.rejects(() => loadRadiographicsSeedManifest(temporary), /pubs\.rsna\.org/);
  await unlink(temporary);
});

test("rejects invalid DOI values", async () => {
  const temporary = "/tmp/radiographics-invalid-seed.json";
  await writeFile(temporary, JSON.stringify({ version: "radiographics-seed-v1", articles: [{ title: "Example article", rsnaUrl: "https://pubs.rsna.org/doi/10.1148/rg.1", sourceSubspecialty: "Thoracic", doi: "not-a-doi" }] }));
  await assert.rejects(() => loadRadiographicsSeedManifest(temporary), /invalid DOI/);
  await unlink(temporary);
});
