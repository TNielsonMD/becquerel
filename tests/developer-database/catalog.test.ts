import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildCatalog,
  coverage,
  filterConcepts,
  pagination,
  type Records,
} from "../../lib/developer-database/catalog";
import {
  DATABASE_SECTIONS,
  validSection,
} from "../../lib/developer-database/navigation";
import { readFile } from "node:fs/promises";
const timestamp = "2026-10-04T00:00:00Z";
export function fixture(): Records {
  return {
    literature: [
      {
        id: "rg",
        canonical_name: "Hepatocellular carcinoma",
        normalized_key: "hepatocellular_carcinoma",
        concept_type: "pathology",
        description: "Generic concept",
        updated_at: timestamp,
      },
    ],
    secondLook: [
      {
        id: "sl",
        concept_key: "hcc",
        display_name: "Hepatocellular carcinoma",
        lifecycle_status: "validated",
        updated_at: timestamp,
      },
    ],
    synonyms: [{ concept_id: "rg", synonym: "HCC" }],
    aliases: [],
    mappings: [
      {
        id: "map",
        canonical_topic: "Hepatocellular carcinoma",
        normalized_topic: "hepatocellular carcinoma",
        radiopaedia_slug: "hepatocellular-carcinoma",
        radiopaedia_url:
          "https://radiopaedia.org/articles/hepatocellular-carcinoma",
        status: "verified",
        verified_at: timestamp,
        updated_at: timestamp,
      },
    ],
    articles: [
      {
        id: "article",
        title: "HCC imaging",
        publication_year: 2025,
        doi: "10.1/hcc",
        pmid: "123",
        has_abstract: true,
        needs_review: true,
      },
    ],
    relationships: [
      {
        article_id: "article",
        concept_id: "rg",
        importance: "primary",
        relationship_source: "model",
      },
    ],
    taxonomy: [
      {
        id: "class",
        dimension: "study_type",
        key: "liver_mri",
        display_name: "MRI Liver",
        status: "active",
        modality_id: "mri",
        updated_at: timestamp,
      },
    ],
    taxonomyAliases: [{ taxonomy_value_id: "class", alias_key: "hepatic_mri" }],
    applicability: [
      {
        second_look_concept_id: "sl",
        taxonomy_value_id: "class",
        rule_type: "include",
      },
    ],
    topics: [
      {
        topic_key: "hepatocellular_carcinoma",
        title: "Hepatocellular carcinoma",
        created_at: timestamp,
        updated_at: timestamp,
      },
    ],
  };
}
test("exact identities reconcile cross-references without merging registries", () => {
  const d = buildCatalog(fixture());
  assert.equal(d.concepts.length, 2);
  const c = d.concepts.find((c) => c.id === "rg")!;
  assert.deepEqual(c.aliases, ["HCC"]);
  assert.deepEqual(c.articles, ["article"]);
  assert.deepEqual(c.secondLook, ["sl"]);
  assert.deepEqual(c.mappingIds, ["map"]);
  assert.deepEqual(c.learnKeys, ["hepatocellular_carcinoma"]);
  assert.deepEqual(c.classificationIds, ["class"]);
  assert.equal(coverage(c, d), "Complete");
  assert.equal(d.orphanRelationships, 0);
  assert.equal(d.classifications[0].aliases[0], "hepatic_mri");
  assert.equal(
    d.topics.find((t) => t.key === "hepatocellular_carcinoma")!.source,
    "Generated",
  );
  assert.equal(d.topics.find((t) => t.key === "cirrhosis")!.source, "Built-in");
});
test("alias searches and all relationship filters use actual state", () => {
  const r = fixture();
  const d = buildCatalog(r);
  assert.equal(
    filterConcepts(d, "HCC", "all")[0].name,
    "Hepatocellular carcinoma",
  );
  assert.equal(filterConcepts(d, "", "active").length, 1);
  assert.equal(filterConcepts(d, "", "has-radiopaedia").length, 2);
  assert.equal(filterConcepts(d, "", "missing-radiopaedia").length, 0);
  r.mappings[0].status = "rejected";
  const rejected = buildCatalog(r);
  assert.equal(filterConcepts(rejected, "", "missing-radiopaedia").length, 2);
  assert.equal(coverage(rejected.concepts[0], rejected), "Partial");
});
test("missing identities are not fabricated and malformed relationships are detected", () => {
  const r = fixture();
  r.mappings = [];
  r.relationships.push({ article_id: "missing", concept_id: "missing" });
  const d = buildCatalog(r);
  assert.equal(d.orphanRelationships, 1);
  assert.equal(d.concepts[0].mappingIds.length, 0);
  r.secondLook[0].display_name = "Unrelated";
  r.secondLook[0].concept_key = "unrelated";
  const separate = buildCatalog(r);
  assert.equal(
    separate.concepts.find((c) => c.id === "sl")!.articles.length,
    0,
  );
});
test("pagination clamps invalid or excessive page inputs and keeps long lists bounded", () => {
  assert.equal(
    pagination(
      Array.from({ length: 70 }, (_, i) => i),
      "NaN",
    ).rows.length,
    25,
  );
  assert.equal(pagination([1], "-1").page, 1);
  assert.equal(pagination([1], "999").page, 1);
  assert.equal(pagination([], null).pages, 1);
});
test("all eight Database destinations and existing groups remain connected", async () => {
  assert.equal(DATABASE_SECTIONS.length, 8);
  for (const [section] of DATABASE_SECTIONS) assert.ok(validSection(section));
  assert.equal(validSection("raw-sql"), false);
  const nav = await readFile("components/DeveloperNavigation.tsx", "utf8");
  for (const group of ["Tools", "Database", "Operations"])
    assert.ok(nav.includes(group));
  for (const route of ["members", "analytics", "costs", "system"]) {
    assert.ok(nav.includes(`/developer/${route}`));
    assert.ok(
      (await readFile(`app/developer/${route}/page.tsx`, "utf8")).length,
    );
  }
  const legacy = await readFile("app/developer/second-look/page.tsx", "utf8");
  assert.match(legacy, /redirect\("\/developer\/database\/second-look"\)/);
});
