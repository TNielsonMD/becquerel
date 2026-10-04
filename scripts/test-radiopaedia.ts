import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { normalizeRadiopaediaTopic, normalizeRadiopaediaUrl, radiopaediaSlug } from "../lib/radiopaedia/normalize";

async function main() {
  assert.equal(radiopaediaSlug("Cirrhosis"), "cirrhosis");
  assert.equal(radiopaediaSlug("Hepatocellular carcinoma"), "hepatocellular-carcinoma");
  assert.equal(radiopaediaSlug("Adrenal incidentaloma"), "adrenal-incidentaloma");
  assert.equal(radiopaediaSlug("Pancreatic cystic lesions"), "pancreatic-cystic-lesions");
  assert.equal(radiopaediaSlug("  Crohn’s disease (small bowel) / fistula & abscess  "), "crohns-disease-small-bowel-fistula-and-abscess");
  assert.equal(normalizeRadiopaediaTopic("Hepatocellular   Carcinoma"), "hepatocellular carcinoma");
  assert.deepEqual(normalizeRadiopaediaUrl("https://www.radiopaedia.org/articles/Cirrhosis/"), { slug: "cirrhosis", url: "https://radiopaedia.org/articles/cirrhosis" });
  for (const unsafe of ["javascript:alert(1)", "https://example.com/articles/cirrhosis", "https://radiopaedia.org/cases/cirrhosis", "data:text/plain,test"]) assert.throws(() => normalizeRadiopaediaUrl(unsafe));

  const [migration, verifierMigration, service, route, pane, reading] = await Promise.all([
    readFile("supabase/migrations/20261002170000_radiopaedia_topic_mappings.sql", "utf8"),
    readFile("supabase/migrations/20261002171000_radiopaedia_initial_verifier.sql", "utf8"),
    readFile("lib/radiopaedia/topicMapping.ts", "utf8"),
    readFile("app/api/radiopaedia-mappings/route.ts", "utf8"),
    readFile("components/LearnPane.tsx", "utf8"),
    readFile("lib/learn/suggestedReading.ts", "utf8"),
  ]);
  assert.match(migration, /normalized_topic text not null unique/);
  assert.match(migration, /status in \('candidate', 'verified', 'rejected'\)/);
  assert.match(migration, /Authenticated users read Radiopaedia mappings/);
  assert.doesNotMatch(migration, /for (insert|update|delete) to authenticated/i);
  assert.doesNotMatch(migration, /\b(article_text|report_text|raw_report|case_text)\s+text\b/i);
  assert.match(verifierMigration, /can_manage_radiopaedia = true/);
  assert.match(verifierMigration, /lower\(trim\(first_name\)\) = 'tanner'/);
  assert.match(verifierMigration, /lower\(trim\(last_name\)\) = 'nielson'/);
  assert.match(service, /ignoreDuplicates: true/);
  assert.match(service, /!existing\.has/);
  assert.match(route, /canManageRadiopaedia/);
  assert.match(route, /status: "verified"/);
  assert.match(route, /status: "rejected"/);
  assert.match(route, /source: "human_corrected"/);
  assert.match(pane, /Suggested Reading/);
  assert.doesNotMatch(pane, /Quick Reference/);
  assert.match(pane, /Verified/);
  assert.match(pane, /Verify/);
  assert.match(pane, /Reject/);
  assert.match(pane, /resources\.filter\(resource => resource\.source === "radiographics"\)/);
  assert.match(reading, /return \[\.\.\.radiopaedia,/);
  assert.match(reading, /limit: Math\.max\(1, Math\.min\(limitPerTopic, 3\)\)/);
  assert.match(reading, /mapping\.status === "rejected"/);
  console.log("Radiopaedia checks passed: deterministic slugs, strict URL validation, unique global mappings, read-only client RLS, privileged review actions, rejected omission, and Suggested Reading ordering.");
}

main().catch((error) => { console.error("Radiopaedia checks failed.", error); process.exitCode = 1; });
