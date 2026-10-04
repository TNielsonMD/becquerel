import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("migration enforces idempotent articles, concepts, relationships, and private writes", async () => {
  const sql = await readFile("supabase/migrations/20261002100000_radiographics_knowledge.sql", "utf8");
  assert.match(sql, /identity_key text not null unique/);
  assert.match(sql, /radiographics_articles_doi_unique/);
  assert.match(sql, /normalized_key text not null unique/);
  assert.match(sql, /unique \(article_id, concept_id\)/);
  assert.match(sql, /enable row level security/g);
  assert.doesNotMatch(sql, /create policy[^;]+for (?:insert|update|delete) to authenticated/is);
  assert.doesNotMatch(sql, /\b(report_text|patient_id|accession_number|clinical_history)\s+(?:text|uuid|jsonb)/i);
});
