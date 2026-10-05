export const DATABASE_SECTIONS = [
  ["overview", "Overview", "Knowledge-base health"],
  ["second-look", "Second Look", "Corpus and taxonomy"],
  ["concepts", "Clinical Concepts", "Canonical concepts and aliases"],
  ["radiopaedia", "Radiopaedia Links", "Article mappings and verification"],
  ["radiographics", "RadioGraphics", "Curated literature corpus"],
  [
    "classifications",
    "Study Classifications",
    "Modalities, regions and study types",
  ],
  ["learn", "Learn Topics", "Durable knowledge cache"],
  ["references", "Reference Mapping", "Cross-reference coverage"],
] as const;
export type Section = (typeof DATABASE_SECTIONS)[number][0];
export function validSection(s: string): s is Section {
  return DATABASE_SECTIONS.some(([key]) => key === s);
}
