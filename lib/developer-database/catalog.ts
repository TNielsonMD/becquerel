import { normalizeRadiopaediaTopic } from "@/lib/radiopaedia/normalize";
import { normalizeTopicKey } from "@/lib/learn/topicKeys";
import { SEED_TOPICS } from "@/lib/learn/seedRepository";
import type { CanonicalLearnTopic } from "@/lib/types";

export { DATABASE_SECTIONS, validSection } from "./navigation";
export type { Section } from "./navigation";
export type Concept = {
  id: string;
  source: "literature" | "second-look";
  key: string;
  name: string;
  type: string;
  status: string;
  description: string | null;
  aliases: string[];
  updated: string;
  articles: string[];
  secondLook: string[];
  mappingIds: string[];
  learnKeys: string[];
  classificationIds: string[];
};
export type Mapping = {
  id: string;
  canonical_topic: string;
  normalized_topic: string;
  radiopaedia_slug: string;
  radiopaedia_url: string;
  status: string;
  verified_at: string | null;
  updated_at: string;
};
export type Article = {
  id: string;
  title: string;
  publication_year: number | null;
  doi: string | null;
  pmid: string | null;
  hasAbstract: boolean;
  needs_review: boolean;
  conceptIds: string[];
  relationships: { conceptId: string; importance: string; source: string }[];
};
export type Classification = {
  id: string;
  dimension: string;
  key: string;
  display_name: string;
  status: string;
  description: string | null;
  modality_id: string | null;
  updated_at: string;
  aliases: string[];
  conceptIds: string[];
};
export type Topic = {
  key: string;
  title: string;
  source: "Built-in" | "Generated";
  created: string | null;
  updated: string | null;
  content: CanonicalLearnTopic | null;
  mappingIds: string[];
  articleIds: string[];
  conceptIds: string[];
  durable: boolean;
};
export type Catalog = {
  concepts: Concept[];
  mappings: Mapping[];
  articles: Article[];
  classifications: Classification[];
  topics: Topic[];
  orphanRelationships: number;
  duplicateAliases: number;
};
export type Row = Record<string, any>; // Database records are narrowed to the explicit select lists in data.ts.
export type Records = {
  literature: Row[];
  secondLook: Row[];
  synonyms: Row[];
  aliases: Row[];
  mappings: Mapping[];
  articles: Row[];
  relationships: Row[];
  taxonomy: Row[];
  taxonomyAliases: Row[];
  applicability: Row[];
  topics: Row[];
};
const identity = (s: string) => normalizeRadiopaediaTopic(s);
const identities = (c: Concept) =>
  new Set([c.key, c.name, ...c.aliases].map(identity));
const same = (a: Set<string>, b: Set<string>) => [...a].some((x) => b.has(x));
const unique = (xs: string[]) => [...new Set(xs)];
function groupRows(rows: Row[], key: string) {
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const list = groups.get(row[key]) ?? [];
    list.push(row);
    groups.set(row[key], list);
  }
  return groups;
}
export function buildCatalog(r: Records): Catalog {
  const synonyms = groupRows(r.synonyms, "concept_id");
  const aliases = groupRows(r.aliases, "concept_id");
  const articleLinks = groupRows(r.relationships, "article_id");
  const conceptArticles = groupRows(r.relationships, "concept_id");
  const taxonomyAliases = groupRows(r.taxonomyAliases, "taxonomy_value_id");
  const taxonomyRules = groupRows(r.applicability, "taxonomy_value_id");
  const conceptRules = groupRows(r.applicability, "second_look_concept_id");
  const articleIds = new Set(r.articles.map((a) => a.id));
  const taxonomyIds = new Set(r.taxonomy.map((t) => t.id));

  const concepts: Concept[] = [
    ...r.literature.map((c) => ({
      id: c.id,
      source: "literature" as const,
      key: c.normalized_key,
      name: c.canonical_name,
      type: c.concept_type,
      status: "Curated",
      description: c.description,
      updated: c.updated_at,
      aliases: (synonyms.get(c.id) ?? []).map((a) => a.synonym),
    })),
    ...r.secondLook.map((c) => ({
      id: c.id,
      source: "second-look" as const,
      key: c.concept_key,
      name: c.display_name,
      type: "Second Look",
      status: c.lifecycle_status,
      description: null,
      updated: c.updated_at,
      aliases: (aliases.get(c.id) ?? []).map((a) => a.alias_key),
    })),
  ].map((c) => ({
    ...c,
    articles: [],
    secondLook: [],
    mappingIds: [],
    learnKeys: [],
    classificationIds: [],
  }));
  const byId = new Map(concepts.map((c) => [c.id, c]));
  const conceptsByIdentity = new Map<string, Concept[]>();
  for (const c of concepts)
    for (const i of identities(c))
      conceptsByIdentity.set(i, [...(conceptsByIdentity.get(i) ?? []), c]);
  const matches = (key: string, name: string) =>
    unique(
      [
        ...(conceptsByIdentity.get(identity(key)) ?? []),
        ...(conceptsByIdentity.get(identity(name)) ?? []),
      ].map((c) => c.id),
    );
  const articles: Article[] = r.articles.map((a) => {
    const links = articleLinks.get(a.id) ?? [];
    return {
      id: a.id,
      title: a.title,
      publication_year: a.publication_year,
      doi: a.doi,
      pmid: /^\d+$/.test(String(a.pmid ?? "")) ? String(a.pmid) : null,
      hasAbstract: Boolean(a.has_abstract),
      needs_review: a.needs_review,
      conceptIds: links
        .filter((l) => byId.has(l.concept_id))
        .map((l) => l.concept_id),
      relationships: links
        .filter((l) => byId.has(l.concept_id))
        .map((l) => ({
          conceptId: l.concept_id,
          importance: l.importance,
          source: l.relationship_source,
        })),
    };
  });
  const classifications: Classification[] = r.taxonomy.map((c) => ({
    id: c.id,
    dimension: c.dimension,
    key: c.key,
    display_name: c.display_name,
    status: c.status,
    description: c.description,
    modality_id: c.modality_id,
    updated_at: c.updated_at,
    aliases: (taxonomyAliases.get(c.id) ?? []).map((a) => a.alias_key),
    conceptIds: (taxonomyRules.get(c.id) ?? [])
      .filter((a) => byId.has(a.second_look_concept_id))
      .map((a) => a.second_look_concept_id),
  }));
  const topics: Topic[] = Object.values(SEED_TOPICS).map((t) => ({
    key: t.topicKey,
    title: t.title,
    source: "Built-in",
    created: null,
    updated: null,
    content: t,
    mappingIds: [],
    articleIds: [],
    conceptIds: [],
    durable: r.topics.some((d) => d.topic_key === t.topicKey),
  }));
  for (const t of r.topics)
    if (!topics.some((b) => b.key === t.topic_key))
      topics.push({
        key: t.topic_key,
        title: t.title,
        source: "Generated",
        created: t.created_at,
        updated: t.updated_at,
        content: null,
        mappingIds: [],
        articleIds: [],
        conceptIds: [],
        durable: true,
      });
  const mappingIndex = new Map<string, string[]>();
  for (const m of r.mappings)
    mappingIndex.set(m.normalized_topic, [
      ...(mappingIndex.get(m.normalized_topic) ?? []),
      m.id,
    ]);
  for (const c of concepts) {
    const related = unique(
      [...identities(c)].flatMap((i) =>
        (conceptsByIdentity.get(i) ?? []).map((other) => other.id),
      ),
    ).map((id) => byId.get(id)!);
    c.secondLook = related
      .filter((x) => x.source === "second-look")
      .map((x) => x.id);
    c.articles = unique(
      related.flatMap((x) =>
        (conceptArticles.get(x.id) ?? [])
          .filter((l) => articleIds.has(l.article_id))
          .map((l) => l.article_id),
      ),
    );
    c.mappingIds = unique(
      [...identities(c)].flatMap((i) => mappingIndex.get(i) ?? []),
    );
    c.learnKeys = topics
      .filter(
        (t) =>
          same(new Set([identity(t.key), identity(t.title)]), identities(c)) ||
          [c.key, ...c.aliases].some((k) => normalizeTopicKey(k) === t.key),
      )
      .map((t) => t.key);
    c.classificationIds = unique(
      c.secondLook.flatMap((id) =>
        (conceptRules.get(id) ?? [])
          .filter((r) => taxonomyIds.has(r.taxonomy_value_id))
          .map((r) => r.taxonomy_value_id),
      ),
    );
  }
  for (const t of topics) {
    t.conceptIds = matches(t.key, t.title);
    t.mappingIds = unique([
      ...(mappingIndex.get(identity(t.title)) ?? []),
      ...t.conceptIds.flatMap((id) => byId.get(id)!.mappingIds),
    ]);
    t.articleIds = unique(t.conceptIds.flatMap((id) => byId.get(id)!.articles));
  }
  const aliasCount = new Map<string, Set<string>>();
  for (const c of concepts)
    for (const a of c.aliases) {
      const k = `${c.source}:${identity(a)}`;
      aliasCount.set(k, new Set([...(aliasCount.get(k) ?? []), c.id]));
    }
  return {
    concepts,
    mappings: r.mappings,
    articles,
    classifications,
    topics,
    orphanRelationships:
      r.relationships.filter(
        (l) => !byId.has(l.concept_id) || !articleIds.has(l.article_id),
      ).length +
      r.applicability.filter(
        (l) =>
          !byId.has(l.second_look_concept_id) ||
          !taxonomyIds.has(l.taxonomy_value_id),
      ).length,
    duplicateAliases: [...aliasCount.values()].filter((s) => s.size > 1).length,
  };
}
export function coverage(c: Concept, catalog: Catalog) {
  const mapped = c.mappingIds.some((id) =>
    catalog.mappings.some((m) => m.id === id && m.status !== "rejected"),
  );
  if (
    !mapped &&
    !c.articles.length &&
    !c.learnKeys.length &&
    !c.secondLook.length
  )
    return "Unmapped";
  if (!mapped && !c.articles.length) return "Missing references";
  if (mapped && c.articles.length && c.learnKeys.length && c.secondLook.length)
    return "Complete";
  return "Partial";
}
export const hasMapping = (c: Concept, d: Catalog) =>
  c.mappingIds.some((id) =>
    d.mappings.some((m) => m.id === id && m.status !== "rejected"),
  );
export function filterConcepts(d: Catalog, q: string, filter: string) {
  return d.concepts
    .filter((c) =>
      [c.name, c.key, ...c.aliases].some((v) =>
        v.toLowerCase().includes(q.toLowerCase()),
      ),
    )
    .filter((c) => {
      switch (filter) {
        case "source-literature":
          return c.source === "literature";
        case "source-second-look":
          return c.source === "second-look";
        case "active":
          return c.status === "validated";
        case "deprecated":
          return c.status === "deprecated";
        case "deprecated-referenced":
          return (
            c.status === "deprecated" &&
            (c.articles.length > 0 || hasMapping(c, d))
          );
        case "pending":
          return c.status === "candidate";
        case "missing-radiopaedia":
          return !hasMapping(c, d);
        case "has-radiopaedia":
          return hasMapping(c, d);
        case "has-articles":
          return c.articles.length > 0;
        case "no-references":
          return !hasMapping(c, d) && !c.articles.length;
        case "no-articles":
          return !c.articles.length;
        case "second-look":
          return c.secondLook.length > 0;
        case "has-learn":
          return c.learnKeys.length > 0;
        case "no-learn":
          return !c.learnKeys.length;
        case "missing-description":
          return c.source === "literature" && !c.description?.trim();
        case "complete":
          return coverage(c, d) === "Complete";
        case "partial":
          return coverage(c, d) === "Partial";
        default:
          return true;
      }
    });
}
export function pagination<T>(rows: T[], input: unknown, size = 25) {
  const n = Number(input);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const page = Math.min(
    pages,
    Math.max(1, Number.isFinite(n) ? Math.floor(n) : 1),
  );
  return {
    rows: rows.slice((page - 1) * size, page * size),
    page,
    pages,
    total: rows.length,
  };
}
