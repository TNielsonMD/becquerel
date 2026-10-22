"use client";
import Link from "next/link";
import { ViewLink, ViewForm, PrivateViewProvider, usePrivateView } from "./PrivateNavigation";
import { viewTarget } from "@/lib/ui/private-navigation";
import { DatabaseEditForm } from "./DatabaseEditForm";
import type { articleDetail, topicDetail } from "@/lib/developer-database/clinical-data";
import {
  coverage,
  filterConcepts,
  hasMapping,
  pagination,
  type Catalog,
  type Concept,
  type Mapping,
  type Section,
} from "@/lib/developer-database/catalog";
import { DATABASE_SECTIONS } from "@/lib/developer-database/catalog";
const base = "/developer/database";
const date = (s: string | null | undefined) =>
  s
    ? new Date(s).toLocaleDateString("en-US", { timeZone: "America/Chicago" })
    : "Not recorded";
const human = (s: string) =>
  s.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
const status = (s: string) =>
  s === "validated"
    ? "Active"
    : s === "candidate"
      ? "Pending"
      : s === "low_utility"
        ? "Low utility"
        : human(s);
const queryValue = (v: string | string[] | undefined) =>
  typeof v === "string" ? v : "";
const url = (section: string, params: Record<string, string>) =>
  viewTarget(`${base}/${section}`, params);
function Badge({ children }: { children: React.ReactNode }) {
  return <span className="database-badge">{children}</span>;
}
function External({
  url: href,
  children,
}: {
  url: string;
  children: React.ReactNode;
}) {
  let safe = false;
  try {
    const u = new URL(href);
    safe =
      u.protocol === "https:" &&
      ["radiopaedia.org", "pubmed.ncbi.nlm.nih.gov", "doi.org"].includes(
        u.hostname,
      );
  } catch {}
  return safe ? (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children} ↗
    </a>
  ) : (
    <span>Invalid stored link</span>
  );
}
function Table({
  headers,
  children,
}: {
  headers: string[];
  children: React.ReactNode;
}) {
  return (
    <div className="developer-table-wrap">
      <table className="developer-table database-table">
        <thead>
          <tr>
            {headers.map((h) => (
              <th scope="col" key={h}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
function Controls({
  q,
  filter,
  filters,
  hidden = {},
}: {
  q: string;
  filter: string;
  filters: [string, string][];
  hidden?: Record<string, string>;
}) {
  return (
    <ViewForm className="analytics-controls database-controls">
      <label>
        Search
        <input
          type="search"
          name="q"
          defaultValue={q}
          maxLength={180}
          placeholder="Search names and aliases"
        />
      </label>
      <label>
        Filter
        <select name="filter" defaultValue={filter}>
          <option value="all">All</option>
          {filters.map(([v, l]) => (
            <option value={v} key={v}>
              {l}
            </option>
          ))}
        </select>
      </label>
      {Object.entries(hidden).map(([k, v]) => (
        <input type="hidden" name={k} value={v} key={k} />
      ))}
      <button type="submit">Search</button>
    </ViewForm>
  );
}
function Pages({
  page,
  pages,
  total,
  section,
  q,
  filter,
  dimension,
  concept,
}: {
  page: number;
  pages: number;
  total: number;
  section: string;
  q: string;
  filter: string;
  dimension?: string;
  concept?: string;
}) {
  const href = (p: number) =>
    url(section, {
      q,
      filter,
      page: String(p),
      ...(dimension ? { dimension } : {}),
      ...(concept ? { concept } : {}),
    });
  return (
    <div className="console-pagination">
      {page > 1 && <ViewLink target={href(page - 1)}>← Previous</ViewLink>}
      <span>
        {total} results · Page {page} of {pages}
      </span>
      {page < pages && <ViewLink target={href(page + 1)}>Next →</ViewLink>}
    </div>
  );
}
function Empty({ children }: { children: React.ReactNode }) {
  return <div className="analytics-notice">{children}</div>;
}
function Heading({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="analytics-panel database-detail">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
const conceptFilters: [string, string][] = [
  ["source-literature", "Literature vocabulary"],
  ["source-second-look", "Second Look corpus"],
  ["active", "Active Second Look concepts"],
  ["deprecated", "Deprecated"],
  ["pending", "Pending"],
  ["has-radiopaedia", "Has Radiopaedia"],
  ["missing-radiopaedia", "Missing Radiopaedia"],
  ["has-articles", "Has RadioGraphics"],
  ["no-references", "No references"],
  ["second-look", "Used by Second Look"],
  ["has-learn", "Has Learn topic"],
  ["missing-description", "Literature concepts missing descriptions"],
];
function MappingContent({ m, canEdit }: { m: Mapping; canEdit: boolean }) {
  return (
    <>
      <h3>{m.canonical_topic}</h3>
      <p>
        Article title is not stored separately. Open the exact article to verify
        its title and clinical match.
      </p>
      <dl>
        <dt>Stored slug</dt>
        <dd>
          <code>{m.radiopaedia_slug}</code>
        </dd>
        <dt>Resolved URL</dt>
        <dd className="database-url">{m.radiopaedia_url}</dd>
        <dt>Verification</dt>
        <dd>
          {m.status === "verified"
            ? "Verified"
            : m.status === "rejected"
              ? "Removed / rejected"
              : "Unverified"}
        </dd>
        <dt>Last verified</dt>
        <dd>{date(m.verified_at)}</dd>
        <dt>Updated</dt>
        <dd>{date(m.updated_at)}</dd>
      </dl>
      <External url={m.radiopaedia_url}>Open article</External>
      {canEdit ? (
        <>
          <DatabaseEditForm
            label="Mark verified"
            payload={{
              action: "mapping_verify",
              id: m.id,
              expectedUpdated: m.updated_at,
            }}
          />
          <DatabaseEditForm
            key={m.updated_at}
            label="Save mapping"
            fields={[
              {
                name: "url",
                label: "Radiopaedia article URL",
                value: m.radiopaedia_url,
                type: "url",
                maxLength: 2048,
              },
            ]}
            payload={{
              action: "mapping_save",
              id: m.id,
              topic: m.canonical_topic,
              expectedUpdated: m.updated_at,
            }}
            confirmation={
              m.status === "verified"
                ? "This mapping is currently verified. Changing it will mark the new mapping as unverified until reviewed again."
                : undefined
            }
          />
          <DatabaseEditForm
            label="Remove mapping"
            payload={{
              action: "mapping_remove",
              id: m.id,
              expectedUpdated: m.updated_at,
            }}
            confirmation="Remove this incorrect mapping from reference use? The concept is retained, and the mapping is kept as rejected to prevent automatic recreation."
          />
        </>
      ) : (
        <p>
          Read-only. Radiopaedia management permission is required to change
          mappings.
        </p>
      )}
    </>
  );
}
function ConceptLinks({ c, d }: { c: Concept; d: Catalog }) {
  return (
    <>
      <h3>Second Look</h3>
      {c.secondLook.length ? (
        <ul>
          {c.secondLook.map((id) => {
            const item = d.concepts.find((x) => x.id === id)!;
            return (
              <li key={id}>
                <ViewLink target={url("concepts", { detail: id })}>{item.name}</ViewLink>{" "}
                · {status(item.status)}
              </li>
            );
          })}
        </ul>
      ) : (
        <p>No matching Second Look concept.</p>
      )}
      <h3>Radiopaedia</h3>
      {c.mappingIds.length ? (
        <ul>
          {c.mappingIds.map((id) => {
            const m = d.mappings.find((x) => x.id === id)!;
            return (
              <li key={id}>
                <ViewLink target={url("radiopaedia", { detail: id })}>
                  {m.canonical_topic} · {status(m.status)}
                </ViewLink>
              </li>
            );
          })}
        </ul>
      ) : (
        <p>No Radiopaedia mapping yet.</p>
      )}
      <h3>RadioGraphics</h3>
      {c.articles.length ? (
        <ul>
          {c.articles.slice(0, 50).map((id) => (
            <li key={id}>
              <ViewLink target={url("radiographics", { detail: id })}>
                {d.articles.find((a) => a.id === id)?.title}
              </ViewLink>
            </li>
          ))}
        </ul>
      ) : (
        <p>
          No RadioGraphics articles are currently associated with this concept.
        </p>
      )}
      {c.articles.length > 50 && (
        <p>
          <ViewLink target={url("radiographics", { concept: c.id })}>
            View all {c.articles.length} associated articles
          </ViewLink>
        </p>
      )}
      <h3>Learn</h3>
      {c.learnKeys.length ? (
        <ul>
          {c.learnKeys.map((key) => (
            <li key={key}>
              <ViewLink target={url("learn", { detail: key })}>
                {d.topics.find((t) => t.key === key)?.title}
              </ViewLink>
            </li>
          ))}
        </ul>
      ) : (
        <p>This topic has not yet been generated in Learn.</p>
      )}
      <h3>Classification</h3>
      {c.classificationIds.length ? (
        <ul>
          {c.classificationIds.map((id) => (
            <li key={id}>
              <ViewLink
                target={url("classifications", {
                  detail: id,
                  dimension: d.classifications.find((t) => t.id === id)!
                    .dimension,
                })}
              >
                {d.classifications.find((t) => t.id === id)?.display_name}
              </ViewLink>
            </li>
          ))}
        </ul>
      ) : (
        <p>No applicability classifications are stored for this concept.</p>
      )}
    </>
  );
}
function DatabaseView({
  section,
  d,
  query,
  canEditMappings,
  details,
}: {
  section: Section;
  d: Catalog | null;
  query: Record<string, string | string[] | undefined>;
  canEditMappings: boolean;
  details?: { article?: Awaited<ReturnType<typeof articleDetail>>; topic?: Awaited<ReturnType<typeof topicDetail>>; error?: boolean } | null;
}) {
  const q = queryValue(query.q).slice(0, 180),
    filter = queryValue(query.filter) || "all",
    detail = queryValue(query.detail),
    dimension = queryValue(query.dimension) || "modality",
    concept = queryValue(query.concept);
  const [, title, description] = DATABASE_SECTIONS.find(
    ([key]) => key === section,
  )!;
  if (!d)
    return (
      <main className="developer-members member-analytics database-page">
        <h1>{title}</h1>
        <Empty>
          Knowledge data is temporarily unavailable. Try again later. No
          substitute counts are shown.
        </Empty>
      </main>
    );
  let content: React.ReactNode;
  if (section === "overview") {
    const stats: [string, number, string, string][] = [
      [
        "Canonical literature concepts",
        d.concepts.filter((c) => c.source === "literature").length,
        "concepts",
        "source-literature",
      ],
      [
        "Second Look concepts",
        d.concepts.filter((c) => c.source === "second-look").length,
        "concepts",
        "source-second-look",
      ],
      [
        "Active Second Look concepts",
        d.concepts.filter((c) => c.status === "validated").length,
        "concepts",
        "active",
      ],
      [
        "Deprecated concepts",
        d.concepts.filter((c) => c.status === "deprecated").length,
        "concepts",
        "deprecated",
      ],
      [
        "Pending taxonomy candidates",
        d.classifications.filter((t) => t.status === "candidate").length,
        "classifications",
        "pending",
      ],
      [
        "Radiopaedia mappings",
        d.mappings.filter((m) => m.status !== "rejected").length,
        "radiopaedia",
        "all",
      ],
      [
        "Verified Radiopaedia mappings",
        d.mappings.filter((m) => m.status === "verified").length,
        "radiopaedia",
        "verified",
      ],
      [
        "Concepts missing Radiopaedia",
        d.concepts.filter((c) => !hasMapping(c, d)).length,
        "concepts",
        "missing-radiopaedia",
      ],
      ["RadioGraphics articles", d.articles.length, "radiographics", "all"],
      [
        "Articles with abstracts",
        d.articles.filter((a) => a.hasAbstract).length,
        "radiographics",
        "has-abstract",
      ],
      [
        "Articles needing review",
        d.articles.filter((a) => a.needs_review).length,
        "radiographics",
        "needs-review",
      ],
      [
        "Study classifications",
        d.classifications.filter((t) => t.dimension === "study_type").length,
        "classifications",
        "all",
      ],
      [
        "Durable Learn entries",
        d.topics.filter((t) => t.durable).length,
        "learn",
        "durable",
      ],
      [
        "Article-to-concept relationships",
        d.articles.reduce((n, a) => n + a.relationships.length, 0),
        "references",
        "all",
      ],
    ];
    const health: [string, number, string, string][] = [
      [
        "Literature concepts missing descriptions",
        d.concepts.filter(
          (c) => c.source === "literature" && !c.description?.trim(),
        ).length,
        "concepts",
        "missing-description",
      ],
      [
        "Concepts without Radiopaedia",
        d.concepts.filter((c) => !hasMapping(c, d)).length,
        "concepts",
        "missing-radiopaedia",
      ],
      [
        "Unverified Radiopaedia mappings",
        d.mappings.filter((m) => m.status === "candidate").length,
        "radiopaedia",
        "unverified",
      ],
      [
        "Articles without concepts",
        d.articles.filter((a) => !a.conceptIds.length).length,
        "radiographics",
        "no-concepts",
      ],
      [
        "Concepts without references",
        d.concepts.filter((c) => !hasMapping(c, d) && !c.articles.length)
          .length,
        "concepts",
        "no-references",
      ],
      [
        "Learn topics without references",
        d.topics.filter(
          (t) =>
            !t.articleIds.length &&
            !t.mappingIds.some((id) =>
              d.mappings.some((m) => m.id === id && m.status !== "rejected"),
            ),
        ).length,
        "learn",
        "no-references",
      ],
      [
        "Pending classifications",
        d.classifications.filter((t) => t.status === "candidate").length,
        "classifications",
        "pending",
      ],
      [
        "Deprecated concepts with literature references",
        d.concepts.filter(
          (c) =>
            c.status === "deprecated" &&
            (c.articles.length || hasMapping(c, d)),
        ).length,
        "concepts",
        "deprecated-referenced",
      ],
    ];
    content = (
      <>
        <div className="analytics-kpis database-kpis">
          {stats.map(([name, count, s, f]) => (
            <ViewLink
              target={url(s, {
                filter: f,
                ...(name === "Study classifications"
                  ? { dimension: "all" }
                  : s === "classifications"
                    ? { dimension: "all" }
                    : {}),
              })}
              className="analytics-stat"
              key={name}
            >
              <span>{name}</span>
              <strong>{count}</strong>
            </ViewLink>
          ))}
        </div>
        <Heading title="Knowledge health">
          <ul className="database-health">
            {health.map(([name, count, s, f]) => (
              <li key={name}>
                <ViewLink
                  target={url(s, {
                    filter: f,
                    ...(s === "classifications" ? { dimension: "all" } : {}),
                  })}
                >
                  <strong>{count}</strong> {name}
                </ViewLink>
              </li>
            ))}
            <li>
              {d.duplicateAliases} duplicate alias identities within a registry
            </li>
            <li>
              {d.orphanRelationships} orphaned article/applicability
              relationships
            </li>
          </ul>
        </Heading>
        <p className="analytics-notice">
          Counts reflect the current catalog, not historical trends. Literature
          concepts do not have lifecycle statuses; Active refers to validated
          Second Look concepts. Cross-registry links use exact stored names,
          keys and aliases; they are not inferred clinically.
        </p>
      </>
    );
  } else if (section === "concepts" || section === "references") {
    const rows = filterConcepts(d, q, filter);
    const p = pagination(rows, query.page);
    const selected = d.concepts.find((c) => c.id === detail);
    content = (
      <>
        <Controls
          q={q}
          filter={filter}
          filters={
            section === "references"
              ? [
                  ...conceptFilters,
                  ["no-articles", "No RadioGraphics"],
                  ["no-learn", "No Learn"],
                  ["complete", "Complete"],
                  ["partial", "Partial"],
                ]
              : conceptFilters
          }
        />
        {section === "references" && (
          <p className="analytics-notice">
            Complete = matching Second Look concept, a non-rejected Radiopaedia
            link, RadioGraphics articles and a Learn topic. Partial = some
            connections. Missing references = no article references. Unmapped =
            none of these connections. Classification is shown separately; it is
            not required for completeness.
          </p>
        )}
        {p.total ? (
          <Table
            headers={
              section === "references"
                ? [
                    "Concept",
                    "Second Look",
                    "Radiopaedia",
                    "RadioGraphics",
                    "Learn",
                    "Classification",
                    "Coverage",
                  ]
                : [
                    "Concept",
                    "Type / status",
                    "Aliases",
                    "RadioGraphics",
                    "Radiopaedia",
                    "Second Look",
                    "Learn",
                    "Updated",
                  ]
            }
          >
            {p.rows.map((c) => (
              <tr key={c.id}>
                <td>
                  <ViewLink target={url("concepts", { detail: c.id })}>{c.name}</ViewLink>
                  <small>
                    {c.source === "literature"
                      ? "Literature vocabulary"
                      : "Second Look corpus"}
                  </small>
                </td>
                {section === "concepts" ? (
                  <>
                    <td>
                      {human(c.type)}
                      <br />
                      <Badge>{status(c.status)}</Badge>
                    </td>
                    <td>{c.aliases.join(", ") || "No aliases"}</td>
                  </>
                ) : (
                  <td>
                    {c.secondLook.length ? (
                      <ViewLink target={url("concepts", { detail: c.secondLook[0] })}>
                        Linked
                      </ViewLink>
                    ) : (
                      "—"
                    )}
                  </td>
                )}
                <td>
                  {section === "references" ? (
                    <ViewLink
                      target={url("radiopaedia", {
                        q: c.name,
                        detail: c.mappingIds[0] ?? "",
                      })}
                    >
                      {hasMapping(c, d)
                        ? c.mappingIds.some((id) =>
                            d.mappings.some(
                              (m) => m.id === id && m.status === "verified",
                            ),
                          )
                          ? "Verified"
                          : "Unverified"
                        : "Missing"}
                    </ViewLink>
                  ) : (
                    <ViewLink target={url("radiographics", { concept: c.id })}>
                      {c.articles.length} articles
                    </ViewLink>
                  )}
                </td>
                <td>
                  {section === "references" ? (
                    <ViewLink target={url("radiographics", { concept: c.id })}>
                      {c.articles.length} articles
                    </ViewLink>
                  ) : (
                    <ViewLink
                      target={url("radiopaedia", {
                        q: c.name,
                        detail: c.mappingIds[0] ?? "",
                      })}
                    >
                      {hasMapping(c, d) ? "Mapped" : "Missing"}
                    </ViewLink>
                  )}
                </td>
                {section === "concepts" && (
                  <td>{c.secondLook.length ? "Linked" : "—"}</td>
                )}
                <td>
                  {c.learnKeys.length ? (
                    <ViewLink target={url("learn", { detail: c.learnKeys[0] })}>
                      {c.learnKeys.length} topics
                    </ViewLink>
                  ) : (
                    "Not cached"
                  )}
                </td>
                {section === "references" ? (
                  <>
                    <td>
                      {c.classificationIds.length ? (
                        <ViewLink target={url("concepts", { detail: c.id })}>
                          {c.classificationIds.length} rules
                        </ViewLink>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      <Badge>{coverage(c, d)}</Badge>
                    </td>
                  </>
                ) : (
                  <td>{date(c.updated)}</td>
                )}
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No concepts match this search.</Empty>
        )}
        <Pages {...p} section={section} q={q} filter={filter} />
        {selected && (
          <Heading title={selected.name}>
            <p>
              {human(selected.type)} · {status(selected.status)} ·{" "}
              {selected.source === "literature"
                ? "Literature vocabulary"
                : "Second Look corpus"}
            </p>
            <p>{selected.description || "No description is stored."}</p>
            <h3>Aliases</h3>
            {selected.aliases.length ? (
              <ul>
                {selected.aliases.map((a) => (
                  <li key={a}>
                    {a}
                    <DatabaseEditForm
                      label="Remove alias"
                      payload={{
                        action: "alias_remove",
                        source: selected.source,
                        id: selected.id,
                        alias: a,
                      }}
                      confirmation="Remove this alias? Existing concept relationships will be retained."
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p>No aliases yet.</p>
            )}
            <ConceptLinks c={selected} d={d} />
            <h3>Safe edits</h3>
            <DatabaseEditForm
              key={selected.updated}
              label="Save details"
              payload={{
                action: "concept_edit",
                source: selected.source,
                id: selected.id,
                expectedUpdated: selected.updated,
              }}
              fields={[
                {
                  name: "name",
                  label:
                    selected.source === "literature"
                      ? "Concept name"
                      : "Display label",
                  value: selected.name,
                },
                ...(selected.source === "literature"
                  ? [
                      {
                        name: "description",
                        label: "Description",
                        value: selected.description ?? "",
                        multiline: true,
                        required: false,
                      },
                    ]
                  : []),
              ]}
            />
            <DatabaseEditForm
              label="Add alias"
              payload={{
                action: "alias_add",
                source: selected.source,
                id: selected.id,
              }}
              fields={[
                {
                  name: "alias",
                  label:
                    selected.source === "literature"
                      ? "Alias / abbreviation"
                      : "Alias (lowercase_with_underscores)",
                  maxLength: 120,
                },
              ]}
            />
            {selected.source === "second-look" ? (
              <DatabaseEditForm
                label={
                  selected.status === "deprecated"
                    ? "Reactivate for review"
                    : "Deprecate"
                }
                payload={{
                  action: "concept_status",
                  id: selected.id,
                  status:
                    selected.status === "deprecated"
                      ? "candidate"
                      : "deprecated",
                  expectedUpdated: selected.updated,
                }}
                confirmation={
                  selected.status === "deprecated"
                    ? "Return this concept to candidate status for review?"
                    : "Retire this concept from future use without deleting historical relationships?"
                }
              />
            ) : (
              <p>
                Literature concepts have no active/deprecated field. Lifecycle
                changes are available only for Second Look concepts.
              </p>
            )}
            <details>
              <summary>Advanced details</summary>
              <p>
                Stored key: <code>{selected.key}</code>
              </p>
              <p>
                Record: <code>{selected.id}</code>
              </p>
            </details>
          </Heading>
        )}
      </>
    );
  } else if (section === "radiopaedia") {
    const missing = d.concepts
      .filter((c) => !hasMapping(c, d))
      .map((c) => ({ id: c.id, name: c.name, m: null as Mapping | null }));
    const present = d.mappings.map((m) => ({
      id: m.id,
      name: m.canonical_topic,
      m,
    }));
    let rows = (filter === "missing" ? missing : present)
      .filter((r) =>
        [r.name, r.m?.radiopaedia_slug ?? ""].some((s) =>
          s.toLowerCase().includes(q.toLowerCase()),
        ),
      )
      .filter((r) =>
        filter === "verified"
          ? r.m?.status === "verified"
          : filter === "unverified"
            ? r.m?.status === "candidate"
            : filter === "removed"
              ? r.m?.status === "rejected"
              : filter === "all"
                ? r.m?.status !== "rejected"
                : true,
      );
    const p = pagination(rows, query.page);
    const selected = d.mappings.find((m) => m.id === detail);
    const missingConcept = d.concepts.find((c) => c.id === detail);
    const rejected = missingConcept
      ? d.mappings.find(
          (m) =>
            missingConcept.mappingIds.includes(m.id) && m.status === "rejected",
        )
      : undefined;
    content = (
      <>
        <Controls
          q={q}
          filter={filter}
          filters={[
            ["verified", "Verified"],
            ["unverified", "Unverified"],
            ["missing", "Missing"],
            ["removed", "Removed / rejected"],
          ]}
        />
        {p.total ? (
          <Table
            headers={[
              "Concept / topic",
              "Stored slug",
              "Exact resolved URL",
              "Status",
              "Last verified",
              "Updated",
              "Actions",
            ]}
          >
            {p.rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <ViewLink
                    target={url("radiopaedia", {
                      detail: r.id,
                      filter: r.m ? "all" : "missing",
                    })}
                  >
                    {r.name}
                  </ViewLink>
                </td>
                <td>
                  <code>{r.m?.radiopaedia_slug ?? "No mapping yet"}</code>
                </td>
                <td>
                  {r.m ? (
                    <>
                      <span className="database-url">
                        {r.m.radiopaedia_url}
                      </span>
                      <External url={r.m.radiopaedia_url}>
                        Open article
                      </External>
                    </>
                  ) : (
                    "—"
                  )}
                </td>
                <td>
                  <Badge>
                    {r.m
                      ? r.m.status === "verified"
                        ? "Verified"
                        : r.m.status === "rejected"
                          ? "Removed"
                          : "Unverified"
                      : "Missing"}
                  </Badge>
                </td>
                <td>{date(r.m?.verified_at)}</td>
                <td>{date(r.m?.updated_at)}</td>
                <td>
                  {r.m ? (
                    canEditMappings ? (
                      <div className="database-row-actions">
                        <DatabaseEditForm
                          key={`verify-${r.m.id}-${r.m.updated_at}`}
                          label={
                            r.m.status === "verified"
                              ? "Verified"
                              : "Mark verified"
                          }
                          disabled={r.m.status === "verified"}
                          payload={{
                            action: "mapping_verify",
                            id: r.m.id,
                            expectedUpdated: r.m.updated_at,
                          }}
                        />
                        <details>
                          <summary>Edit URL</summary>
                          <DatabaseEditForm
                            key={`edit-${r.m.id}-${r.m.updated_at}`}
                            label="Save URL"
                            fields={[
                              {
                                name: "url",
                                label: "Radiopaedia article URL",
                                value: r.m.radiopaedia_url,
                                type: "url",
                                maxLength: 2048,
                              },
                            ]}
                            payload={{
                              action: "mapping_save",
                              id: r.m.id,
                              topic: r.m.canonical_topic,
                              expectedUpdated: r.m.updated_at,
                            }}
                            confirmation={
                              r.m.status === "verified"
                                ? "Changing this verified URL will mark the mapping as unverified until reviewed again."
                                : undefined
                            }
                          />
                        </details>
                      </div>
                    ) : (
                      <span>
                        Read-only · Radiopaedia management permission required
                      </span>
                    )
                  ) : (
                    <ViewLink
                      target={url("radiopaedia", {
                        detail: r.id,
                        filter: "missing",
                      })}
                    >
                      Add mapping
                    </ViewLink>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No mappings match this search.</Empty>
        )}
        <Pages {...p} section={section} q={q} filter={filter} />
        {selected && (
          <Heading title="Radiopaedia mapping">
            <MappingContent m={selected} canEdit={canEditMappings} />
          </Heading>
        )}
        {missingConcept && !selected && (
          <Heading title={missingConcept.name}>
            <p>No Radiopaedia mapping yet.</p>
            {rejected ? (
              <MappingContent m={rejected} canEdit={canEditMappings} />
            ) : (
              canEditMappings && (
                <DatabaseEditForm
                  label="Create unverified mapping"
                  payload={{
                    action: "mapping_save",
                    topic: missingConcept.name,
                  }}
                  fields={[{ name: "slug", label: "Radiopaedia article slug" }]}
                />
              )
            )}
          </Heading>
        )}
        <p className="analytics-notice">
          Manual verification confirms a clinical match. No automated crawler or
          link-health score is used. Removed mappings remain rejected so normal
          Learn lookup does not recreate them.
        </p>
      </>
    );
  } else if (section === "radiographics") {
    const related = concept ? d.concepts.find((c) => c.id === concept) : null;
    const rows = d.articles
      .filter((a) => !concept || related?.articles.includes(a.id))
      .filter((a) =>
        [
          a.title,
          a.doi ?? "",
          a.pmid ?? "",
          ...a.conceptIds.flatMap((id) => {
            const c = d.concepts.find((c) => c.id === id);
            return c ? [c.name, ...c.aliases] : [];
          }),
        ].some((s) => s.toLowerCase().includes(q.toLowerCase())),
      )
      .filter((a) =>
        filter === "has-abstract"
          ? a.hasAbstract
          : filter === "missing-abstract"
            ? !a.hasAbstract
            : filter === "matched"
              ? Boolean(a.pmid)
              : filter === "unmatched"
                ? !a.pmid
                : filter === "needs-review"
                  ? a.needs_review
                  : filter === "reviewed"
                    ? !a.needs_review
                    : filter === "no-concepts"
                      ? !a.conceptIds.length
                      : filter === "has-concepts"
                        ? a.conceptIds.length > 0
                        : true,
      );
    const p = pagination(rows, query.page);
    const selected = d.articles.find((a) => a.id === detail);
    const full = details?.article ?? null;
    const detailError = details?.error === true;
    content = (
      <>
        <Controls
          q={q}
          filter={filter}
          filters={[
            ["has-abstract", "Has abstract"],
            ["missing-abstract", "Missing abstract"],
            ["matched", "PubMed matched"],
            ["unmatched", "PubMed unmatched"],
            ["needs-review", "Needs review"],
            ["reviewed", "No review flag"],
            ["has-concepts", "Has concepts"],
            ["no-concepts", "No concepts"],
          ]}
          hidden={concept ? { concept } : {}}
        />
        {related && (
          <p>
            Articles associated with {related.name}.{" "}
            <ViewLink target={url("radiographics", {})}>Show all articles</ViewLink>
          </p>
        )}
        {p.total ? (
          <Table
            headers={[
              "Article",
              "Year / DOI",
              "PubMed",
              "Abstract",
              "Concepts / relationships",
              "Review status",
            ]}
          >
            {p.rows.map((a) => (
              <tr key={a.id}>
                <td>
                  <ViewLink target={url(section, { detail: a.id })}>{a.title}</ViewLink>
                </td>
                <td>
                  {a.publication_year ?? "Not recorded"}
                  <small>{a.doi || "No DOI"}</small>
                </td>
                <td>{a.pmid ? "Matched" : "Unmatched"}</td>
                <td>{a.hasAbstract ? "Available" : "Missing"}</td>
                <td>
                  {a.conceptIds.length} concepts · {a.relationships.length}{" "}
                  article associations
                </td>
                <td>
                  <Badge>
                    {a.needs_review ? "Needs review" : "No review flag"}
                  </Badge>
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No RadioGraphics articles match this search.</Empty>
        )}
        <Pages
          {...p}
          section={section}
          q={q}
          filter={filter}
          concept={concept}
        />
        {selected && (
          <Heading title={selected.title}>
            {detailError ? (
              <Empty>Article details are temporarily unavailable.</Empty>
            ) : (
              <>
                <p>
                  {full?.journal} {full?.publication_year}{" "}
                  {full?.volume && `· ${full.volume}`}
                  {full?.issue && `(${full.issue})`} {full?.pages}
                </p>
                <p>{full?.authors?.join(", ") || "Authors not recorded."}</p>
                {selected.doi && (
                  <External
                    url={`https://doi.org/${encodeURIComponent(selected.doi).replaceAll("%2F", "/")}`}
                  >
                    Open DOI
                  </External>
                )}
                {selected.pmid && (
                  <p>
                    <External
                      url={`https://pubmed.ncbi.nlm.nih.gov/${selected.pmid}/`}
                    >
                      Open PubMed · {selected.pmid}
                    </External>
                  </p>
                )}
                <h3>Abstract</h3>
                <p className="database-abstract">
                  {full?.abstract || "No abstract is stored."}
                </p>
                <h3>Concepts and extracted article associations</h3>
                {selected.relationships.length ? (
                  <ul>
                    {selected.relationships.slice(0, 50).map((r) => (
                      <li key={r.conceptId}>
                        <ViewLink target={url("concepts", { detail: r.conceptId })}>
                          {d.concepts.find((c) => c.id === r.conceptId)?.name}
                        </ViewLink>{" "}
                        · {r.importance} · {r.source}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>No concepts are currently associated with this article.</p>
                )}
                <h3>Associated Learn topics</h3>
                {d.topics
                  .filter((t) => t.articleIds.includes(selected.id))
                  .map((t) => (
                    <p key={t.key}>
                      <ViewLink target={url("learn", { detail: t.key })}>
                        {t.title}
                      </ViewLink>
                    </p>
                  ))}
                <p>
                  <Badge>
                    {selected.needs_review ? "Needs review" : "No review flag"}
                  </Badge>
                </p>
                <p>
                  The corpus stores article-to-concept associations, not
                  separate clinical relation triples. No review timestamp is
                  recorded.
                </p>
              </>
            )}
          </Heading>
        )}
      </>
    );
  } else if (section === "classifications") {
    const dim = [
      "all",
      "modality",
      "body_region",
      "study_type",
      "context_tag",
    ].includes(dimension)
      ? dimension
      : "modality";
    const rows = d.classifications
      .filter((t) => dim === "all" || t.dimension === dim)
      .filter((t) =>
        [t.display_name, t.key, ...t.aliases].some((s) =>
          s.toLowerCase().includes(q.toLowerCase()),
        ),
      )
      .filter((t) =>
        filter === "pending"
          ? t.status === "candidate"
          : filter === "deprecated"
            ? t.status === "deprecated"
            : filter === "active"
              ? t.status === "active"
              : filter === "no-rules"
                ? !t.conceptIds.length
                : true,
      );
    const p = pagination(rows, query.page);
    const selected = d.classifications.find((t) => t.id === detail);
    content = (
      <>
        <nav className="database-tabs" aria-label="Classification dimensions">
          {[
            ["all", "All"],
            ["modality", "Modality"],
            ["body_region", "Body Region"],
            ["study_type", "Study Type"],
            ["context_tag", "Context"],
          ].map(([v, l]) => (
            <ViewLink
              key={v}
              aria-current={v === dim ? "page" : undefined}
              target={url(section, { dimension: v })}
            >
              {l}
            </ViewLink>
          ))}
        </nav>
        <Controls
          q={q}
          filter={filter}
          filters={[
            ["active", "Active"],
            ["pending", "Pending"],
            ["deprecated", "Deprecated"],
            ["no-rules", "No applicability rules"],
          ]}
          hidden={{ dimension: dim }}
        />
        {p.total ? (
          <Table
            headers={[
              "Display name",
              "Canonical value",
              "Aliases",
              "Status",
              "Applicability concepts",
              "Modality",
            ]}
          >
            {p.rows.map((t) => (
              <tr key={t.id}>
                <td>
                  <ViewLink target={url(section, { detail: t.id, dimension: dim })}>
                    {t.display_name}
                  </ViewLink>
                </td>
                <td>{t.key}</td>
                <td>{t.aliases.join(", ") || "No aliases"}</td>
                <td>
                  <Badge>{status(t.status)}</Badge>
                </td>
                <td>{new Set(t.conceptIds).size}</td>
                <td>
                  {d.classifications.find((m) => m.id === t.modality_id)
                    ?.display_name ?? "—"}
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No classifications match this search.</Empty>
        )}
        <Pages {...p} section={section} q={q} filter={filter} dimension={dim} />
        {selected && (
          <Heading title={selected.display_name}>
            <p>{selected.description || "No description stored."}</p>
            <p>Aliases: {selected.aliases.join(", ") || "None"}</p>
            <p>Updated {date(selected.updated_at)}</p>
            <DatabaseEditForm
              key={selected.updated_at}
              label="Save details"
              payload={{
                action: "classification_edit",
                id: selected.id,
                expectedUpdated: selected.updated_at,
              }}
              fields={[
                {
                  name: "name",
                  label: "Display label",
                  value: selected.display_name,
                },
                {
                  name: "description",
                  label: "Description",
                  value: selected.description ?? "",
                  multiline: true,
                },
              ]}
            />
            <DatabaseEditForm
              label="Add alias"
              payload={{ action: "classification_alias", id: selected.id }}
              fields={[
                {
                  name: "alias",
                  label: "Alias (lowercase_with_underscores)",
                  maxLength: 120,
                },
              ]}
            />
            <DatabaseEditForm
              label={
                selected.status === "deprecated" ? "Reactivate" : "Deprecate"
              }
              payload={{
                action: "classification_status",
                id: selected.id,
                status:
                  selected.status === "deprecated" ? "active" : "deprecated",
                expectedUpdated: selected.updated_at,
              }}
              confirmation={
                selected.status === "deprecated"
                  ? "Reactivate this existing classification?"
                  : "Retire this classification without deleting historical relationships?"
              }
            />
            <h3>Second Look applicability</h3>
            {selected.conceptIds.length ? (
              <ul>
                {[...new Set(selected.conceptIds)].map((id) => (
                  <li key={id}>
                    <ViewLink target={url("concepts", { detail: id })}>
                      {d.concepts.find((c) => c.id === id)?.name}
                    </ViewLink>
                  </li>
                ))}
              </ul>
            ) : (
              <p>No applicability rules use this classification.</p>
            )}
            <Link href={base + "/second-look"}>
              Review candidates or match to an existing classification in Second
              Look
            </Link>
          </Heading>
        )}
        <p className="analytics-notice">
          Applicability counts represent stored rules, not patient studies.
          Study usage and last-used dates are not loaded here. Canonical
          mappings and aliases follow the existing taxonomy constraints.
        </p>
      </>
    );
  } else {
    const rows = d.topics
      .filter(
        (t) =>
          t.title.toLowerCase().includes(q.toLowerCase()) ||
          t.key.toLowerCase().includes(q.toLowerCase()),
      )
      .filter((t) =>
        filter === "built-in"
          ? t.source === "Built-in"
          : filter === "generated"
            ? t.source === "Generated"
            : filter === "durable"
              ? t.durable
              : filter === "has-radiopaedia"
                ? t.mappingIds.some((id) =>
                    d.mappings.some(
                      (m) => m.id === id && m.status !== "rejected",
                    ),
                  )
                : filter === "missing-radiopaedia"
                  ? !t.mappingIds.some((id) =>
                      d.mappings.some(
                        (m) => m.id === id && m.status !== "rejected",
                      ),
                    )
                  : filter === "has-articles"
                    ? t.articleIds.length > 0
                    : filter === "no-references"
                      ? !t.articleIds.length &&
                        !t.mappingIds.some((id) =>
                          d.mappings.some(
                            (m) => m.id === id && m.status !== "rejected",
                          ),
                        )
                      : true,
      );
    const p = pagination(rows, query.page);
    const selected = d.topics.find((t) => t.key === detail);
    const full = selected?.source === "Generated" ? details?.topic ?? null : selected?.content ?? null;
    const detailError = details?.error === true;
    content = (
      <>
        <Controls
          q={q}
          filter={filter}
          filters={[
            ["built-in", "Built-in"],
            ["generated", "Generated"],
            ["durable", "Durable entries"],
            ["has-radiopaedia", "Has Radiopaedia"],
            ["missing-radiopaedia", "Missing Radiopaedia"],
            ["has-articles", "Has RadioGraphics"],
            ["no-references", "No references"],
          ]}
        />
        {p.total ? (
          <Table
            headers={[
              "Topic",
              "Source",
              "Created",
              "Updated",
              "Concepts",
              "Radiopaedia",
              "RadioGraphics",
            ]}
          >
            {p.rows.map((t) => (
              <tr key={t.key}>
                <td>
                  <ViewLink target={url(section, { detail: t.key })}>{t.title}</ViewLink>
                </td>
                <td>
                  {t.source}
                  {t.source === "Built-in" && t.durable && (
                    <small>Also present in durable cache</small>
                  )}
                </td>
                <td>{date(t.created)}</td>
                <td>{date(t.updated)}</td>
                <td>{t.conceptIds.length}</td>
                <td>
                  {t.mappingIds.some((id) =>
                    d.mappings.some(
                      (m) => m.id === id && m.status !== "rejected",
                    ),
                  )
                    ? "Mapped"
                    : "Missing"}
                </td>
                <td>{t.articleIds.length} articles</td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No Learn topics match this search.</Empty>
        )}
        <Pages {...p} section={section} q={q} filter={filter} />
        {selected && (
          <Heading title={selected.title}>
            <Badge>{selected.source}</Badge>
            {detailError ? (
              <Empty>Cached topic content is temporarily unavailable.</Empty>
            ) : full ? (
              <>
                {(
                  [
                    "associations",
                    "imagingPearls",
                    "mimics",
                    "managementImplications",
                  ] as const
                ).map((k) => (
                  <section key={k}>
                    <h3>{human(k.replace(/([A-Z])/g, "_$1"))}</h3>
                    <ul>
                      {full![k].map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </section>
                ))}
                <h3>Board pearl</h3>
                <p>{full.boardPearl}</p>
              </>
            ) : (
              <p>
                The stored topic content is unavailable or does not match the
                current generic Learn schema.
              </p>
            )}
            <h3>Associated concepts</h3>
            {selected.conceptIds.length ? (
              selected.conceptIds.map((id) => (
                <p key={id}>
                  <ViewLink target={url("concepts", { detail: id })}>
                    {d.concepts.find((c) => c.id === id)?.name}
                  </ViewLink>
                </p>
              ))
            ) : (
              <p>No exact concept association is stored.</p>
            )}
            <h3>Radiopaedia</h3>
            {selected.mappingIds.length ? (
              selected.mappingIds.map((id) => (
                <p key={id}>
                  <ViewLink target={url("radiopaedia", { detail: id })}>
                    {d.mappings.find((m) => m.id === id)?.canonical_topic}
                  </ViewLink>
                </p>
              ))
            ) : (
              <p>No Radiopaedia mapping yet.</p>
            )}
            <h3>RadioGraphics</h3>
            {selected.articleIds.length ? (
              selected.articleIds.slice(0, 50).map((id) => (
                <p key={id}>
                  <ViewLink target={url("radiographics", { detail: id })}>
                    {d.articles.find((a) => a.id === id)?.title}
                  </ViewLink>
                </p>
              ))
            ) : (
              <p>
                No RadioGraphics articles are currently associated with this
                topic.
              </p>
            )}
            <p>
              Created {date(selected.created)} · Updated{" "}
              {date(selected.updated)}
            </p>
            <p>
              {selected.source === "Built-in"
                ? "Built-in topics cannot be deleted."
                : "Cache deletion is unavailable: existing worker memory caches and saved-topic references require coordinated invalidation before deletion can safely guarantee regeneration."}
            </p>
          </Heading>
        )}
        <p className="analytics-notice">
          Last access and reuse counts are not recorded by this cache. Reference
          coverage uses exact stored identities; it does not reproduce ranked
          clinical retrieval. No model calls are made by this browser.
        </p>
      </>
    );
  }
  return (
    <main className="developer-members member-analytics database-page">
      <header className="developer-page-heading">
        <p className="developer-kicker">
          <Link href="/developer">Developer</Link> /{" "}
          <Link href={base + "/overview"}>Database</Link> / {title}
        </p>
        <h1>{title}</h1>
        <p>{description}</p>
      </header>
      {content}
    </main>
  );
}

export function DeveloperDatabase(props: Parameters<typeof DatabaseView>[0]) { const view = usePrivateView(`${base}/${props.section}`); return <PrivateViewProvider value={view}>{view.history}<DatabaseView {...props}/></PrivateViewProvider>; }
