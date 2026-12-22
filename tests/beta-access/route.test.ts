import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { POST } from "../../app/api/beta-access/route";

function submit(body: unknown, headers: Record<string, string> = {}) {
  return POST(new Request("https://example.invalid/api/beta-access", {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));
}

test("invalid, oversized and cross-site requests never reach Supabase", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", () => { throw new Error("Unexpected request."); });
  const valid = { email: "applicant@example.org" };
  for (const input of ["{", {}, null, { email: "invalid" }, { email: 12 }, { ...valid, extra: "x" }]) {
    assert.equal((await submit(input)).status, 400);
  }
  assert.equal((await submit(valid, { "sec-fetch-site": "cross-site" })).status, 403);
  assert.equal((await submit(valid, { "content-type": "text/plain" })).status, 415);
  assert.equal((await submit(" ".repeat(1025), { "content-length": "1" })).status, 413);
  assert.equal(fetch.mock.callCount(), 0);
});

test("service-only RPC, durable deduplication, throttling and storage failures", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const previous = { ...process.env };
  t.after(() => { process.env = previous; });
  process.env.SUPABASE_URL = "https://example.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "synthetic-service-key";
  process.env.VERCEL = "1";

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

  // Keep the actual Supabase client, but route its RPC to isolated PostgreSQL.
  let fault: "error" | "empty" | "network" | undefined;
  const source = "192.0.2.25";
  t.mock.method(globalThis, "fetch", async (url: string | URL, options: RequestInit) => {
    assert.equal(new URL(url).pathname, "/rest/v1/rpc/request_beta_access");
    assert.equal(options.method, "POST");
    const { p_email, p_bucket } = JSON.parse(String(options.body));
    assert.notEqual(p_bucket, source);
    if (fault === "error") return Response.json({ message: p_email }, { status: 400 });
    if (fault === "empty") return Response.json(null);
    if (fault === "network") throw new Error(p_email);
    const result = await db.query<{ accepted: boolean }>(
      "select public.request_beta_access($1,$2) as accepted", [p_email, p_bucket],
    );
    return Response.json(result.rows[0].accepted);
  });

  await db.exec("set role service_role");
  const send = (email: string, address = source) => submit({ email }, { "x-vercel-forwarded-for": address });
  const first = await send("  FIRST@Example.org  ");
  const duplicate = await send("first@example.org");
  for (const response of [first, duplicate]) {
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), { ok: true });
  }
  for (let i = 0; i < 4; i++) assert.equal((await send("first@example.org")).status, 200);
  const throttled = await send("blocked@example.org");
  assert.equal(throttled.status, 429);
  assert.equal(throttled.headers.get("retry-after"), "60");
  assert.equal((await send("other@example.org", "192.0.2.26")).status, 200);
  await db.exec("reset role");
  assert.deepEqual((await db.query("select email from beta_access_requests order by email")).rows, [
    { email: "first@example.org" }, { email: "other@example.org" },
  ]);
  await db.exec("update beta_access_limits set started_at = now() - interval '2 minutes'; set role service_role;");
  assert.equal((await send("later@example.org")).status, 200);

  for (fault of ["error", "empty", "network"] as const) {
    const res = await send("unavailable@example.org");
    assert.equal(res.status, 503);
    assert.doesNotMatch(await res.text(), /unavailable@/);
  }
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  assert.equal((await send("unavailable@example.org")).status, 503);
});
