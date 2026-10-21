import "server-only";

import { createClient } from "@/lib/supabase/server";
import { traceStage } from "@/lib/latency/trace";
import { AuthorizationError, ensureAuthorizedProfile, type AuthorizedUser } from "./authorization-policy";

// Preserve the existing cookie entry point and its public exports.
export * from "./authorization-policy";

export async function requireAuthorizedUser(): Promise<AuthorizedUser> {
  const supabase = await createClient();
  const { data: { user }, error } = await traceStage("auth.supabase_get_user", "database", () => supabase.auth.getUser(), { operation: "auth.getUser" });
  if (error || !user?.email) throw new AuthorizationError(401);
  return ensureAuthorizedProfile(user);
}

export function authErrorResponse(error: unknown) {
  const status = error instanceof AuthorizationError ? error.status : 500;
  return Response.json({ error: status === 401 ? "Authentication required." : status === 403 ? "Access is not approved." : "Authorization is temporarily unavailable." }, { status });
}
