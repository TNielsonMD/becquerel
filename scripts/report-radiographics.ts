import { readFile } from "node:fs/promises";
import { generateRadiographicsQualityReport } from "@/lib/radiographics/reporting";

async function main() {
  try { const text = await readFile(".env.local", "utf8"); for (const line of text.split(/\r?\n/)) { const match = line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/); if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, ""); } } catch {}
  console.log(JSON.stringify(await generateRadiographicsQualityReport(), null, 2));
}
main().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
