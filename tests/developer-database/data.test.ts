import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { readRecords } from "../../lib/developer-database/repository";
test("metadata reads page past Supabase row caps without loading abstracts, cache bodies, activity or vectors", async () => {
  const tables: string[] = [];
  const selects: string[] = [];
  const ranges: number[] = [];
  const articles = Array.from({ length: 501 }, (_, i) => ({
    id: String(i),
    title: `Article ${i}`,
    pmid: "123",
    needs_review: false,
  }));
  const db: any = {
    from(table: string) {
      tables.push(table);
      let fields = "";
      let hasAbstract = false;
      const query: any = {
        select(s: string) {
          fields = s;
          selects.push(s);
          return query;
        },
        order() {
          return query;
        },
        not() {
          hasAbstract = true;
          return query;
        },
        neq() {
          return query;
        },
        async range(from: number, to: number) {
          ranges.push(from);
          const rows =
            table === "radiographics_articles"
              ? hasAbstract
                ? [{ id: "0" }]
                : articles
              : [];
          return { data: rows.slice(from, to + 1), error: null };
        },
      };
      return query;
    },
  };
  const data = await readRecords(db);
  assert.equal(data.articles.length, 501);
  assert.equal(data.articles[0].has_abstract, true);
  assert.equal(data.articles[1].has_abstract, false);
  assert.ok(ranges.includes(500));
  assert.ok(
    !selects.some(
      (s) => s.includes("*") || s.includes("content") || s.includes("abstract"),
    ),
  );
  assert.ok(!tables.includes("review_events"));
  assert.ok(!tables.includes("member_api_requests"));
  assert.ok(!tables.includes("radiographics_article_embeddings"));
});
test("query failures do not yield partial catalogs or fabricate empty counts", async () => {
  const db: any = {
    from() {
      const query: any = {
        select() {
          return query;
        },
        not() {
          return query;
        },
        neq() {
          return query;
        },
        order() {
          return query;
        },
        range: async () => ({
          data: null,
          error: { message: "secret SQL error" },
        }),
      };
      return query;
    },
  };
  await assert.rejects(readRecords(db), /Knowledge data is unavailable/);
});
test("page reads authorize before service-role queries and browser code contains no admin client", async () => {
  const data = await readFile("lib/developer-database/data.ts", "utf8");
  assert.match(data, /import ["']server-only["']/);
  assert.match(data, /requireAuthorizedUser/);
  assert.match(data, /canManageSecondLookCatalog/);
  assert.ok(
    data.indexOf(
      "await requireDatabaseDeveloper();",
      data.indexOf("async function loadDatabase"),
    ) < data.indexOf("buildCatalog(await readRecords())"),
  );
  const page = await readFile(
    "app/developer/database/[section]/page.tsx",
    "utf8",
  );
  assert.match(page, /await requireClinicalDatabasePage\(\)/);
  assert.doesNotMatch(page, /loadDatabase|loadSecondLookCorpus|articleDetail|topicDetail|createAdminClient/);
  assert.match(page, /validSection/);
  for (const file of [
    "components/DatabaseEditForm.tsx",
    "components/DeveloperNavigation.tsx",
  ]) {
    const source = await readFile(file, "utf8");
    assert.doesNotMatch(
      source,
      /createAdminClient|SUPABASE_SERVICE_ROLE_KEY|\.from\(/,
    );
  }
  for (const migration of [
    "20261003130000_second_look_taxonomy.sql",
    "20261004130000_durable_learn_cache.sql",
  ]) {
    const source = await readFile(`supabase/migrations/${migration}`, "utf8");
    assert.match(source, /enable row level security/);
    assert.doesNotMatch(
      source,
      /create policy.*for (insert|update|delete).*authenticated/is,
    );
  }
});
