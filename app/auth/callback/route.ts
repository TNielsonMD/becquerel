import { NextResponse } from "next/server";
import { AuthorizationError, ensureAuthorizedProfile } from "@/lib/auth/authorized-user";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const supabase = await createClient();
  if (!code) return NextResponse.redirect(new URL("/login?error=oauth", url.origin));
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(new URL("/login?error=oauth", url.origin));
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login?error=oauth", url.origin));
  try { await ensureAuthorizedProfile(user); return NextResponse.redirect(new URL("/revisions", url.origin)); }
  catch (error) {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL(error instanceof AuthorizationError && error.status === 403 ? "/access-denied" : "/auth-error", url.origin));
  }
}
