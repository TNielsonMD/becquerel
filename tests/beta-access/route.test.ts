import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { POST } from "../../app/api/beta-access/route";

test("closed beta rejects all submissions without reading the body or contacting Supabase", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", () => { throw new Error("Unexpected request."); });
  const valid = JSON.stringify({ email: "applicant@example.org" });
  for (const [body, site] of [[valid, "same-origin"], [valid, "cross-site"], ["{", "none"], [" ".repeat(1025), "none"]]) {
    const request = new Request("https://example.invalid/api/beta-access", {
      method: "POST",
      headers: { "content-type": "application/json", "sec-fetch-site": site },
      body,
    });
    const response = await POST(request);
    assert.equal(request.bodyUsed, false);
    assert.equal(response.status, 403);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.match((await response.json()).error, /closed institutional beta/i);
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test("the existing beta migration restricts the RPC to the service role and deduplicates and throttles submissions", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec("create role anon; create role authenticated; create role service_role;");
  await db.exec(await readFile("supabase/migrations/20261217110000_beta_access_requests.sql", "utf8"));
  for (const role of ["anon", "authenticated"]) {
    await db.exec("set role " + role);
    for (const table of ["beta_access_requests", "beta_access_limits"]) {
      await assert.rejects(db.query("select * from public." + table), /permission denied/);
    }
    await assert.rejects(db.query("select public.request_beta_access('a@example.org', 'shared')"), /permission denied/);
    await db.exec("reset role");
  }

  async function send(email: string, bucket = "first") {
    const result = await db.query<{ accepted: boolean }>(
      "select public.request_beta_access($1,$2) as accepted", [email, bucket],
    );
    return result.rows[0].accepted;
  }
  await db.exec("set role service_role");
  for (let i = 0; i < 6; i++) assert.equal(await send("first@example.org"), true);
  assert.equal(await send("blocked@example.org"), false);
  assert.equal(await send("other@example.org", "other"), true);
  await db.exec("reset role");
  assert.deepEqual((await db.query("select email from beta_access_requests order by email")).rows, [
    { email: "first@example.org" }, { email: "other@example.org" },
  ]);
  await db.exec("update beta_access_limits set started_at = now() - interval '2 minutes'; set role service_role;");
  assert.equal(await send("later@example.org"), true);
});
