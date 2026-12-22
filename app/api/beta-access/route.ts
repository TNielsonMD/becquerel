import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { z } from "zod";
import { normalizeEmail } from "@/lib/auth/utils";
import { createAdminClient } from "@/lib/supabase/admin";

const input = z.object({
  email: z.string().trim().max(254).email().transform(normalizeEmail),
}).strict();
const maxBytes = 1024;
const headers = { "Cache-Control": "no-store" };

function fail(status: number, error: string) {
  return Response.json({ error }, {
    status,
    headers: status === 429 ? { ...headers, "Retry-After": "60" } : headers,
  });
}

// Trust only the hosting platform's own forwarded address. Other deployments
// share a bucket. Never send a raw address to the database.
function rateBucket(request: Request) {
  const address = request.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim();
  if (process.env.VERCEL !== "1" || !address || !isIP(address)) return "shared";
  return createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update("beta-access:" + address)
    .digest("hex");
}

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return fail(403, "Request access from the Becquerel website.");
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return fail(415, "Expected a JSON request.");
  }

  let email: string;
  try {
    // Bound the actual stream even for chunked requests without Content-Length.
    const reader = request.body?.getReader();
    if (!reader) return fail(400, "Enter a valid email address.");
    const bytes = new Uint8Array(maxBytes);
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.length > maxBytes) {
        await reader.cancel();
        return fail(413, "Please submit only your email address.");
      }
      bytes.set(value, size);
      size += value.length;
    }
    const body = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size));
    email = input.parse(JSON.parse(body)).email;
  } catch {
    return fail(400, "Enter a valid email address.");
  }

  try {
    const { data, error } = await createAdminClient().rpc("request_beta_access", {
      p_email: email,
      p_bucket: rateBucket(request),
    }).abortSignal(AbortSignal.timeout(8_000));
    if (!error && data === true) return Response.json({ ok: true }, { headers });
    if (!error && data === false) return fail(429, "Please wait a minute and try again.");
  } catch {
    // Do not surface or log Supabase errors, which can include the submitted email.
  }
  return fail(503, "Access requests are temporarily unavailable. Please try again later.");
}
