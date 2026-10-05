import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MutationSchema,
  mutateDatabase,
} from "../../lib/developer-database/mutations";
import { databasePatch } from "../../lib/developer-database/handler";
const id = "00000000-0000-4000-8000-000000000001",
  actor = "00000000-0000-4000-8000-000000000002",
  timestamp = "2026-10-04T00:00:00Z";
function fakeDb(initial: Record<string, any>) {
  let row = { ...initial };
  let inserted: Record<string, any> | undefined;
  const calls: string[] = [];
  return {
    get row() {
      return row;
    },
    get inserted() {
      return inserted;
    },
    calls,
    from(table: string) {
      calls.push(table);
      let filters: Record<string, unknown> = {};
      let changes: Record<string, any> | undefined;
      let select = false;
      const query: any = {
        select() {
          select = true;
          return query;
        },
        eq(k: string, v: unknown) {
          filters[k] = v;
          return query;
        },
        update(c: Record<string, any>) {
          changes = c;
          return query;
        },
        insert(c: Record<string, any>) {
          inserted = c;
          return query;
        },
        delete() {
          calls.push("delete");
          return query;
        },
        async maybeSingle() {
          const matches = Object.entries(filters).every(
            ([k, v]) => row[k] === v,
          );
          if (changes && matches) row = { ...row, ...changes };
          return { data: matches ? row : null, error: null };
        },
        async single() {
          return query.maybeSingle();
        },
        then(resolve: any) {
          if (changes) row = { ...row, ...changes };
          return Promise.resolve({
            error: null,
            data: select ? row : null,
          }).then(resolve);
        },
      };
      return query;
    },
  };
}
test("verification preserves exact slug and URL and persists verifier and timestamp", async () => {
  const db = fakeDb({
    id,
    status: "candidate",
    updated_at: timestamp,
    radiopaedia_slug: "portal-vein-thrombosis",
    radiopaedia_url: "https://radiopaedia.org/articles/portal-vein-thrombosis",
  });
  await mutateDatabase(
    db as any,
    { action: "mapping_verify", id, expectedUpdated: timestamp },
    actor,
    timestamp,
  );
  assert.equal(db.row.status, "verified");
  assert.equal(db.row.verified_by, actor);
  assert.equal(db.row.verified_at, timestamp);
  assert.equal(db.row.radiopaedia_slug, "portal-vein-thrombosis");
});
test("editing a verified mapping requires confirmation and resets verification", async () => {
  const db = fakeDb({ id, status: "verified", updated_at: timestamp });
  await assert.rejects(
    mutateDatabase(
      db as any,
      {
        action: "mapping_save",
        id,
        topic: "Portal vein thrombosis",
        slug: "portal-vein-thrombosis",
        expectedUpdated: timestamp,
      },
      actor,
    ),
  );
  await mutateDatabase(
    db as any,
    {
      action: "mapping_save",
      id,
      topic: "Portal vein thrombosis",
      slug: "portal-vein-thrombosis",
      expectedUpdated: timestamp,
      confirmed: true,
    },
    actor,
    timestamp,
  );
  assert.equal(db.row.status, "candidate");
  assert.equal(db.row.verified_at, null);
  assert.equal(
    db.row.radiopaedia_url,
    "https://radiopaedia.org/articles/portal-vein-thrombosis",
  );
});
test("URL edits persist a matching slug and canonical article URL and reset verification", async () => {
  const input = MutationSchema.parse({
    action: "mapping_save",
    id,
    topic: "Portal vein thrombosis",
    url: "https://www.radiopaedia.org/articles/portal-vein-thrombosis-2?lang=us",
    expectedUpdated: timestamp,
    confirmed: true,
  });
  const db = fakeDb({
    id,
    status: "verified",
    updated_at: timestamp,
    verified_at: timestamp,
    verified_by: actor,
  });
  await mutateDatabase(db as any, input, actor, timestamp);
  assert.equal(db.row.radiopaedia_slug, "portal-vein-thrombosis-2");
  assert.equal(
    db.row.radiopaedia_url,
    "https://radiopaedia.org/articles/portal-vein-thrombosis-2",
  );
  assert.equal(db.row.status, "candidate");
  assert.equal(db.row.verified_at, null);
  assert.equal(db.row.verified_by, null);
});
test("URL edits reject unsafe destinations and ambiguous URL/slug payloads", () => {
  const base = {
    action: "mapping_save",
    id,
    topic: "Portal vein thrombosis",
    expectedUpdated: timestamp,
  };
  for (const url of [
    "http://radiopaedia.org/articles/hcc",
    "https://example.com/articles/hcc",
    "https://radiopaedia.org.evil.com/articles/hcc",
    "https://radiopaedia.org/search",
    "invalid",
  ])
    assert.equal(MutationSchema.safeParse({ ...base, url }).success, false);
  assert.equal(MutationSchema.safeParse(base).success, false);
  assert.equal(
    MutationSchema.safeParse({
      ...base,
      slug: "hcc",
      url: "https://radiopaedia.org/articles/hcc",
    }).success,
    false,
  );
});
test("remove retains concept and rejected mapping to prevent automatic recreation", async () => {
  const db = fakeDb({ id, status: "verified", updated_at: timestamp });
  assert.equal(
    MutationSchema.safeParse({
      action: "mapping_remove",
      id,
      expectedUpdated: timestamp,
    }).success,
    false,
  );
  await mutateDatabase(
    db as any,
    {
      action: "mapping_remove",
      id,
      expectedUpdated: timestamp,
      confirmed: true,
    },
    actor,
    timestamp,
  );
  assert.equal(db.row.status, "rejected");
  assert.equal(db.row.rejected_by, actor);
  assert.ok(!db.calls.includes("delete"));
});
test("stale verification cannot overwrite a newer mapping", async () => {
  const db = fakeDb({
    id,
    status: "candidate",
    updated_at: "2026-10-04T01:00:00Z",
  });
  await assert.rejects(
    mutateDatabase(
      db as any,
      { action: "mapping_verify", id, expectedUpdated: timestamp },
      actor,
    ),
  );
  assert.equal(db.row.status, "candidate");
});
test("safe concept edits do not mutate keys, clinical prompt text or applicability", async () => {
  const db = fakeDb({
    id,
    canonical_name: "Old",
    normalized_key: "stable_key",
    updated_at: timestamp,
  });
  await mutateDatabase(
    db as any,
    {
      action: "concept_edit",
      source: "literature",
      id,
      name: "New",
      description: "Generic definition",
      expectedUpdated: timestamp,
    },
    actor,
    timestamp,
  );
  assert.equal(db.row.canonical_name, "New");
  assert.equal(db.row.normalized_key, "stable_key");
  assert.equal(db.row.description, "Generic definition");
  assert.ok(!db.calls.includes("second_look_concept_applicability"));
  assert.equal(
    MutationSchema.safeParse({ action: "concept_delete", id, confirmed: true })
      .success,
    false,
  );
  assert.equal(
    MutationSchema.safeParse({
      action: "learn_delete",
      key: "cirrhosis",
      confirmed: true,
    }).success,
    false,
  );
});
test("new aliases insert without silently remapping existing aliases", async () => {
  const db = fakeDb({ id });
  await mutateDatabase(
    db as any,
    { action: "alias_add", id, source: "literature", alias: "HCC" },
    actor,
  );
  assert.equal(db.inserted?.normalized_synonym, "hcc");
  assert.equal(db.inserted?.synonym, "HCC");
  assert.equal(
    MutationSchema.safeParse({
      action: "alias_remove",
      id,
      source: "literature",
      alias: "HCC",
    }).success,
    false,
  );
});
test("classification edits preserve canonical key and modality identity", async () => {
  const db = fakeDb({
    id,
    dimension: "study_type",
    key: "mri_liver",
    modality_id: "mri",
    updated_at: timestamp,
  });
  await mutateDatabase(
    db as any,
    {
      action: "classification_edit",
      id,
      name: "MRI Liver",
      description: "Description",
      expectedUpdated: timestamp,
    },
    actor,
    timestamp,
  );
  assert.equal(db.row.key, "mri_liver");
  assert.equal(db.row.modality_id, "mri");
  assert.equal(db.row.display_name, "MRI Liver");
});
const request = (body: unknown, origin = "https://test.local") =>
  new Request("https://test.local/api/developer/database", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", origin },
    body: JSON.stringify(body),
  });
test("anonymous and normal users cannot invoke admin mutations", async () => {
  let writes = 0;
  const common = {
    canMap: async () => true,
    mutate: async () => {
      writes++;
    },
  };
  const anonymous = databasePatch({
    ...common,
    authenticate: async () => new Response(null, { status: 401 }),
    isDeveloper: async () => false,
  });
  assert.equal((await anonymous(request({}))).status, 401);
  const normal = databasePatch({
    ...common,
    authenticate: async () => ({ id: actor, email: "normal@example.com" }),
    isDeveloper: async () => false,
  });
  assert.equal((await normal(request({}))).status, 403);
  assert.equal(writes, 0);
});
test("developer success, independent Radiopaedia permission, CSRF and sanitized errors", async () => {
  let writes = 0;
  const deps = {
    authenticate: async () => ({ id: actor, email: "developer@example.com" }),
    isDeveloper: async () => true,
    canMap: async () => false,
    mutate: async () => {
      writes++;
    },
  };
  const body = { action: "mapping_verify", id, expectedUpdated: timestamp };
  assert.equal((await databasePatch(deps)(request(body))).status, 403);
  assert.equal(writes, 0);
  assert.equal(
    (await databasePatch({ ...deps, canMap: async () => true })(request(body)))
      .status,
    200,
  );
  assert.equal(writes, 1);
  assert.equal(
    (await databasePatch(deps)(request(body, "https://evil.example"))).status,
    403,
  );
  const failed = await databasePatch({
    ...deps,
    canMap: async () => true,
    mutate: async () => {
      throw new Error("SQL service-role secret");
    },
  })(request(body));
  assert.equal(failed.status, 400);
  assert.doesNotMatch(await failed.text(), /SQL|secret|service-role/);
});
