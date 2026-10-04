import { readFile } from "node:fs/promises";

async function main() {
  const env = await readFile(".env.local", "utf8");
  for (const line of env.split(/\r?\n/)) { const match = line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/); if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, ""); }
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY; const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !service || !publicKey) throw new Error("Supabase environment is incomplete");
  const resources = ["radiographics_articles", "radiographics_source_entries", "radiographics_concepts", "radiographics_concept_synonyms", "radiographics_article_concepts", "radiographics_article_embeddings", "radiographics_ingestion_runs", "radiographics_ingestion_failures", "radiographics_article_catalog"];
  const checks = [];
  for (const resource of resources) {
    const response = await fetch(`${url}/rest/v1/${resource}?select=*&limit=1`, { headers: { apikey: service, Authorization: `Bearer ${service}`, Prefer: "count=exact" } });
    checks.push({ resource, status: response.status, exists: response.ok });
  }
  const anon = await fetch(`${url}/rest/v1/radiographics_articles?select=id&limit=1`, { headers: { apikey: publicKey } });
  const anonRows = anon.ok ? await anon.json() as unknown[] : [];
  console.log(JSON.stringify({ checks, anonymousArticleRowsVisible: anonRows.length, anonymousEnumerationBlocked: anonRows.length === 0 }, null, 2));
}
main().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
