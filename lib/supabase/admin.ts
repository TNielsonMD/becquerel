import "server-only";

import { authenticationFetch, checkAuthenticationCancellation } from "@/lib/auth/cancellation";

import { createClient } from "@supabase/supabase-js";

export function createAdminClient(signal?: AbortSignal) {
  checkAuthenticationCancellation(signal);
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Server Supabase configuration is missing.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, ...(signal ? { global: { fetch: authenticationFetch(signal) } } : {}) });
}
