import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { searchRadiographicsArticles } from "@/lib/radiographics/search";

async function loadLocalEnv() { try { const text = await readFile(resolve(".env.local"), "utf8"); for (const line of text.split(/\r?\n/)) { const match = line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/); if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, ""); } } catch {} }
const queries = ["adrenal incidentaloma", "pancreatic cyst", "pancreatic ductal adenocarcinoma staging", "HCC portal vein tumor thrombus", "Crohn disease", "interstitial lung disease pulmonary fibrosis", "renal mass", "prostate MRI", "temporal bone trauma", "ovarian torsion"];
async function main() {
  await loadLocalEnv(); const results = [];
  for (const query of queries) { const rows = await searchRadiographicsArticles({ query, limit: 5 }); results.push({ query, results: rows }); console.log(`${query}: ${rows.length} results`); }
  await mkdir("tests/results/radiographics", { recursive: true });
  await writeFile("tests/results/radiographics/search-validation.json", `${JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2)}\n`);
  const md = results.map(({ query, results }) => `## ${query}\n\n| Rank | Article | Matched concepts | Relevance |\n|---:|---|---|---:|\n${results.map((row, index) => `| ${index + 1} | ${row.title} | ${row.matchedConcepts.join(", ")} | ${row.relevanceScore.toFixed(4)} |`).join("\n")}`).join("\n\n");
  await writeFile("tests/results/radiographics/search-validation.md", `# RadioGraphics hybrid-search validation\n\n${md}\n`);
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
