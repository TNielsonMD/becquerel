import { mkdir, writeFile } from "node:fs/promises";
import { radiographicsDb } from "./database";

export async function generateRadiographicsQualityReport() {
  const db = radiographicsDb();
  async function all(table: string, columns: string) { const output: any[] = []; let from = 0; while (true) { const { data, error } = await db.from(table).select(columns).range(from, from + 999); if (error) throw error; output.push(...(data ?? [])); if ((data?.length ?? 0) < 1000) return output; from += 1000; } }
  const [catalog, articles, sourceEntries, relations, concepts] = await Promise.all([
    all("radiographics_article_catalog", "*"),
    all("radiographics_articles", "id,abstract,raw_metadata,enrichment_status,embedding_status,needs_review"),
    all("radiographics_source_entries", "article_id,source_subspecialty,source_list_label,source_page_url"),
    all("radiographics_article_concepts", "importance,concept_id"),
    all("radiographics_concepts", "id,concept_type"),
  ]);
  const detailById = new Map(articles.map((row) => [row.id, row]));
  const catalogById = new Map(catalog.map((row) => [row.id, row]));
  const conceptTypes = new Map(concepts.map((row) => [row.id, row.concept_type]));
  const byContentSource: Record<string, number> = {}; const byConceptType: Record<string, number> = {};
  for (const row of catalog) byContentSource[row.content_source] = (byContentSource[row.content_source] ?? 0) + 1;
  for (const relation of relations) { const type = conceptTypes.get(relation.concept_id) ?? "unknown"; byConceptType[type] = (byConceptType[type] ?? 0) + 1; }
  const average = (importance: string) => articles.length ? relations.filter((row) => row.importance === importance).length / articles.length : 0;
  const specialtyIds = new Map<string, Set<string>>();
  for (const entry of sourceEntries) { const ids = specialtyIds.get(entry.source_subspecialty) ?? new Set<string>(); ids.add(entry.article_id); specialtyIds.set(entry.source_subspecialty, ids); }
  const bySubspecialty = Object.fromEntries([...specialtyIds].sort(([a], [b]) => a.localeCompare(b)).map(([name, ids]) => {
    const rows = [...ids].map((id) => detailById.get(id)).filter(Boolean); const abstractCount = rows.filter((row) => row.abstract).length;
    return [name, { sourceEntries: sourceEntries.filter((entry) => entry.source_subspecialty === name).length, uniqueArticles: ids.size, articlesWithAbstract: abstractCount,
      abstractCoverage: ids.size ? abstractCount / ids.size : 0, enriched: rows.filter((row) => row.enrichment_status === "complete").length,
      embedded: rows.filter((row) => row.embedding_status === "complete").length, failures: rows.filter((row) => row.enrichment_status === "failed" || row.embedding_status === "failed").length }];
  }));
  const memberships = new Map<string, string[]>();
  for (const entry of sourceEntries) memberships.set(entry.article_id, [...(memberships.get(entry.article_id) ?? []), `${entry.source_subspecialty} — ${entry.source_list_label ?? "Unlabeled"}`]);
  const sampleIds: string[] = []; const queues = [...specialtyIds.values()].map((ids) => [...ids]);
  while (sampleIds.length < 30 && queues.some((queue) => queue.length)) for (const queue of queues) { const id = queue.shift(); if (id && !sampleIds.includes(id)) sampleIds.push(id); if (sampleIds.length >= 30) break; }
  const sample = sampleIds.map((id) => { const row = catalogById.get(id); const detail = detailById.get(id); return { title: row?.title, doi: row?.doi,
    sourceSubspecialty: row?.source_subspecialty, sourceMemberships: memberships.get(id) ?? [], abstractSource: detail?.raw_metadata?.abstractSource ?? null,
    generatedSummary: row?.generated_summary, primaryConcepts: row?.primary_concepts ?? [], majorConcepts: row?.major_concepts ?? [], supportingConcepts: row?.supporting_concepts ?? [], needsReview: detail?.needs_review ?? false }; });
  const metrics = { totalArticles: articles.length, sourceEntries: sourceEntries.length, withDoi: catalog.filter((row) => row.doi).length,
    pubmedMatched: articles.filter((row) => row.raw_metadata?.pubmed).length, pubmedAbstracts: articles.filter((row) => row.raw_metadata?.abstractSource === "pubmed").length,
    crossrefOnlyAbstracts: articles.filter((row) => row.raw_metadata?.abstractSource === "crossref").length, withAbstract: articles.filter((row) => row.abstract).length,
    abstractCoverage: articles.length ? articles.filter((row) => row.abstract).length / articles.length : 0, metadataOnly: articles.filter((row) => !row.abstract).length,
    enriched: articles.filter((row) => row.enrichment_status === "complete").length, enrichmentFailures: articles.filter((row) => row.enrichment_status === "failed").length,
    embedded: articles.filter((row) => row.embedding_status === "complete").length, lowConfidence: articles.filter((row) => row.needs_review).length,
    canonicalConcepts: concepts.length, articleConceptRelationships: relations.length, averageConceptsPerArticle: articles.length ? relations.length / articles.length : 0,
    averagePrimaryConcepts: average("primary"), averageMajorConcepts: average("major"), averageSupportingConcepts: average("supporting"), bySubspecialty, byContentSource, byConceptType };
  await mkdir("tests/results/radiographics", { recursive: true });
  await writeFile("tests/results/radiographics/quality-report.json", `${JSON.stringify({ generatedAt: new Date().toISOString(), metrics, sample }, null, 2)}\n`);
  const specialtyTable = Object.entries(bySubspecialty).map(([name, value]) => { const v: any = value; return `| ${name} | ${v.sourceEntries} | ${v.uniqueArticles} | ${v.articlesWithAbstract} | ${(v.abstractCoverage * 100).toFixed(1)}% | ${v.enriched} | ${v.embedded} | ${v.failures} |`; }).join("\n");
  const samples = sample.map((row) => `## ${row.title}\n\n- DOI: ${row.doi}\n- Source memberships: ${row.sourceMemberships.join("; ")}\n- Abstract source: ${row.abstractSource ?? "none"}\n- Primary: ${row.primaryConcepts.join(", ") || "None"}\n- Major: ${row.majorConcepts.join(", ") || "None"}\n- Supporting: ${row.supportingConcepts.join(", ") || "None"}\n- Needs review: ${row.needsReview}\n- Summary: ${row.generatedSummary ?? "Not enriched"}`).join("\n\n");
  const markdown = `# RadioGraphics quality report\n\nThis is a manual-review aid and does not automatically judge clinical quality.\n\n## Metrics\n\n\`\`\`json\n${JSON.stringify({ ...metrics, bySubspecialty: undefined, byConceptType: undefined }, null, 2)}\n\`\`\`\n\n## Subspecialty coverage\n\n| Subspecialty | Source Entries | Unique Articles | Articles With Abstract | Abstract Coverage | Enriched | Embedded | Failures |\n|---|---:|---:|---:|---:|---:|---:|---:|\n${specialtyTable}\n\n## Representative manual-review sample\n\n${samples}\n`;
  await writeFile("tests/results/radiographics/quality-report.md", markdown);
  return metrics;
}
