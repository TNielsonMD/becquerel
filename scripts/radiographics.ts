import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { discoverRadiographics, radiographicsStatus, reprocessStoredRadiographics, runRadiographicsIngestion, writeIngestionReport } from "@/lib/radiographics/pipeline";
import { searchRadiographicsArticles } from "@/lib/radiographics/search";

async function loadLocalEnv() {
  try {
    const text = await readFile(resolve(".env.local"), "utf8");
    for (const line of text.split(/\r?\n/)) {
      const match = line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/); if (!match || process.env[match[1]]) continue;
      process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, "");
    }
  } catch { /* Environment may already be injected. */ }
}

function numberFlag(name: string) { const arg = process.argv.find((value) => value.startsWith(`--${name}=`)); return arg ? Number(arg.split("=")[1]) : undefined; }
function stringFlag(name: string) { const arg = process.argv.find((value) => value.startsWith(`--${name}=`)); return arg ? arg.slice(name.length + 3) : undefined; }
const has = (name: string) => process.argv.includes(`--${name}`);

async function main() {
await loadLocalEnv();
const mode = process.argv[2] || "status";
const positionalManifest = mode === "ingest-manifest" ? process.argv[3] : undefined;
const options = { dryRun: has("dry-run"), limit: numberFlag("limit"), forceEnrich: has("force-enrich") || mode === "re-enrich", forceEmbed: has("force-embed") || mode === "re-embed", retryFailures: has("retry-failures"), manifestPath: stringFlag("manifest") || positionalManifest };

if (mode === "discover") {
  const result = options.manifestPath ? await (await import("@/lib/radiographics/pipeline")).discoverRadiographicsFromManifest(options.manifestPath) : await discoverRadiographics();
  console.log(JSON.stringify({ sourcePages: result.pages, articleLinks: result.entries.length, uniqueArticles: result.uniqueArticles }, null, 2));
} else if (mode === "ingest" || mode === "ingest-manifest") {
  if (mode === "ingest-manifest" && !options.manifestPath) throw new Error("Usage: npm run radiographics -- ingest-manifest <manifest.json> [--limit=25]");
  const result = await runRadiographicsIngestion(options); await writeIngestionReport(result, options.limit ? `sample-${options.limit}` : "latest");
  console.log(JSON.stringify(result.metrics, null, 2));
} else if (mode === "enrich" || mode === "re-enrich") {
  console.log(JSON.stringify(await reprocessStoredRadiographics("enrich", options), null, 2));
} else if (mode === "embed" || mode === "re-embed") {
  console.log(JSON.stringify(await reprocessStoredRadiographics("embed", options), null, 2));
} else if (mode === "status") {
  const status = await radiographicsStatus(); console.log(JSON.stringify({ ...status, rows: undefined }, null, 2));
} else if (mode === "search") {
  const query = process.argv.slice(3).filter((value) => !value.startsWith("--")).join(" ");
  if (!query) throw new Error("Usage: npm run radiographics -- search <query>");
  console.log(JSON.stringify(await searchRadiographicsArticles({ query, concepts: query.split(/\s+/), limit: numberFlag("limit") }), null, 2));
} else throw new Error(`Unknown mode: ${mode}`);
}

main().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
