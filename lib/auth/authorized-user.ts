import "server-only";

import type { User } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_TYPOGRAPHY, type ReviewMode, type ReviewOptions, type ThemeName, type TypographyPreferences } from "@/lib/types";
import { displayName, normalizeEmail } from "./utils";
import { traceStage } from "@/lib/latency/trace";

export type UserProfile = { userId: string; email: string; firstName: string; lastName: string; displayName: string };
export type UserPreferences = { theme: ThemeName; options: ReviewOptions; learnEnabled: boolean; reviewMode: ReviewMode; typography: TypographyPreferences };
export type AuthorizedUser = { authUser: User; profile: UserProfile; preferences: UserPreferences };
export class AuthorizationError extends Error { constructor(public status: 401 | 403 | 500) { super("Access unavailable."); } }

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: "refined-blue",
  options: { secondLook: true, majorEditsOnly: true },
  learnEnabled: true,
  reviewMode: "full",
  typography: DEFAULT_TYPOGRAPHY,
};

export async function requireAuthorizedUser(): Promise<AuthorizedUser> {
  const supabase = await createClient();
  const { data: { user }, error } = await traceStage("auth.supabase_get_user", "database", () => supabase.auth.getUser(), { operation: "auth.getUser" });
  if (error || !user?.email) throw new AuthorizationError(401);
  return ensureAuthorizedProfile(user);
}

export async function ensureAuthorizedProfile(user: User): Promise<AuthorizedUser> {
  if (!user.email) throw new AuthorizationError(401);
  const admin = createAdminClient();
  const email = normalizeEmail(user.email);
  const { data: allowed, error: allowedError } = await traceStage("auth.db.allowed_user", "database", () => admin
    .from("allowed_users").select("email,first_name,last_name").eq("email", email).eq("is_active", true).maybeSingle(), { operation: "select", table: "allowed_users" });
  if (allowedError) throw new AuthorizationError(500);
  if (!allowed) throw new AuthorizationError(403);

  const profileRow = {
    user_id: user.id,
    email,
    first_name: allowed.first_name,
    last_name: allowed.last_name,
    display_name: displayName(allowed.first_name, allowed.last_name),
    updated_at: new Date().toISOString(),
  };
  const { data: profile, error: profileError } = await traceStage("auth.db.profile_upsert", "database", () => admin.from("profiles")
    .upsert(profileRow, { onConflict: "user_id" })
    .select("user_id,email,first_name,last_name,display_name").single(), { operation: "upsert_select", table: "profiles" });
  if (profileError || !profile) throw new AuthorizationError(500);

  const defaults = {
    user_id: user.id, theme: DEFAULT_PREFERENCES.theme,
    second_look_enabled: true, major_edits_only: true, learn_enabled: true,
    review_mode: DEFAULT_PREFERENCES.reviewMode,
    font_family: DEFAULT_PREFERENCES.typography.fontFamily, font_size: DEFAULT_PREFERENCES.typography.fontSize,
  };
  const { error: insertError } = await traceStage("auth.db.preferences_default", "database", () => admin.from("user_preferences").upsert(defaults, { onConflict: "user_id", ignoreDuplicates: true }), { operation: "upsert", table: "user_preferences" });
  if (insertError) throw new AuthorizationError(500);
  const { data: preferences, error: preferencesError } = await traceStage("auth.db.preferences_select", "database", () => admin.from("user_preferences")
    .select("theme,second_look_enabled,major_edits_only,learn_enabled,review_mode,font_family,font_size").eq("user_id", user.id).single(), { operation: "select", table: "user_preferences" });
  if (preferencesError || !preferences) throw new AuthorizationError(500);

  return {
    authUser: user,
    profile: { userId: profile.user_id, email: profile.email, firstName: profile.first_name, lastName: profile.last_name, displayName: profile.display_name },
    preferences: {
      theme: preferences.theme as ThemeName,
      options: { secondLook: preferences.second_look_enabled, majorEditsOnly: preferences.major_edits_only },
      learnEnabled: preferences.learn_enabled,
      reviewMode: (preferences.review_mode ?? "full") as ReviewMode,
      typography: {
        fontFamily: preferences.font_family as TypographyPreferences["fontFamily"],
        fontSize: preferences.font_size as TypographyPreferences["fontSize"],
      },
    },
  };
}

export function authErrorResponse(error: unknown) {
  const status = error instanceof AuthorizationError ? error.status : 500;
  return Response.json({ error: status === 401 ? "Authentication required." : status === 403 ? "Access is not approved." : "Authorization is temporarily unavailable." }, { status });
}
