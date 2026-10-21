import "server-only";

import type { User } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_TYPOGRAPHY, type ReviewMode, type ReviewOptions, type ThemeName, type TypographyPreferences } from "@/lib/types";
import { displayName, normalizeEmail } from "./utils";
import { authenticationQuery, checkAuthenticationCancellation } from "./cancellation";
import { traceStage } from "@/lib/latency/trace";

export type UserProfile = { userId: string; email: string; firstName: string; lastName: string; displayName: string };
export type UserPreferences = { theme: ThemeName; options: ReviewOptions; learnEnabled: boolean; reviewMode: ReviewMode; typography: TypographyPreferences };
export type AuthorizedUser = { authUser: User; profile: UserProfile; preferences: UserPreferences };
export type MemberPermissions = { canManageSecondLookCatalog: boolean; canManageRadiopaedia: boolean };
export type AuthorizedMember = AuthorizedUser & { permissions: MemberPermissions };
export class AuthorizationError extends Error { constructor(public status: 401 | 403 | 500) { super("Access unavailable."); } }

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: "refined-blue",
  options: { secondLook: true, majorEditsOnly: true },
  learnEnabled: true,
  reviewMode: "full",
  typography: DEFAULT_TYPOGRAPHY,
};

/** Fresh membership and permissions in one query; no cross-request authorization cache. */
export async function ensureAuthorizedMember(user: User, signal?: AbortSignal): Promise<AuthorizedMember> {
  checkAuthenticationCancellation(signal);
  if (!user.email) throw new AuthorizationError(401);
  const admin = createAdminClient(signal);
  const email = normalizeEmail(user.email);
  const { data: allowed, error: allowedError } = await traceStage("auth.db.allowed_user", "database", () => authenticationQuery(admin
    .from("allowed_users").select("email,first_name,last_name,can_manage_second_look_catalog,can_manage_radiopaedia").eq("email", email).eq("is_active", true), signal).maybeSingle(), { operation: "select", table: "allowed_users" });
  checkAuthenticationCancellation(signal);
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
  const profileFields = "user_id,email,first_name,last_name,display_name";
  const existing = await traceStage("auth.db.profile_select", "database", () => authenticationQuery(admin.from("profiles")
    .select(profileFields).eq("user_id", user.id), signal).maybeSingle(), { operation: "select", table: "profiles" });
  checkAuthenticationCancellation(signal);
  if (existing.error) throw new AuthorizationError(500);
  let profile = existing.data;
  // Keep allowlist name/email synchronization, without rewriting unchanged rows.
  // The existing user_id uniqueness/upsert still handles simultaneous first use.
  if (!profile || profile.email !== email || profile.first_name !== allowed.first_name ||
      profile.last_name !== allowed.last_name || profile.display_name !== profileRow.display_name) {
    const updated = await traceStage("auth.db.profile_upsert", "database", () => authenticationQuery(admin.from("profiles")
      .upsert(profileRow, { onConflict: "user_id" }).select(profileFields), signal).single(), { operation: "upsert_select", table: "profiles" });
    checkAuthenticationCancellation(signal);
    if (updated.error || !updated.data) throw new AuthorizationError(500);
    profile = updated.data;
  }

  const defaults = {
    user_id: user.id, theme: DEFAULT_PREFERENCES.theme,
    second_look_enabled: true, major_edits_only: true, learn_enabled: true,
    review_mode: DEFAULT_PREFERENCES.reviewMode,
    font_family: DEFAULT_PREFERENCES.typography.fontFamily, font_size: DEFAULT_PREFERENCES.typography.fontSize,
  };
  const preferenceFields = "theme,second_look_enabled,major_edits_only,learn_enabled,review_mode,font_family,font_size";
  const loaded = await traceStage("auth.db.preferences_select", "database", () => authenticationQuery(admin.from("user_preferences")
    .select(preferenceFields).eq("user_id", user.id), signal).maybeSingle(), { operation: "select", table: "user_preferences" });
  checkAuthenticationCancellation(signal);
  if (loaded.error) throw new AuthorizationError(500);
  let preferences = loaded.data;
  if (!preferences) {
    const { error: insertError } = await traceStage("auth.db.preferences_default", "database", () => authenticationQuery(admin.from("user_preferences")
      .upsert(defaults, { onConflict: "user_id", ignoreDuplicates: true }), signal), { operation: "upsert", table: "user_preferences" });
    checkAuthenticationCancellation(signal);
    if (insertError) throw new AuthorizationError(500);
    // A concurrent request may have inserted/customized the row. Never return the
    // proposed defaults instead of the actual authoritative stored preferences.
    const initialized = await traceStage("auth.db.preferences_select", "database", () => authenticationQuery(admin.from("user_preferences")
      .select(preferenceFields).eq("user_id", user.id), signal).single(), { operation: "select", table: "user_preferences" });
    checkAuthenticationCancellation(signal);
    if (initialized.error || !initialized.data) throw new AuthorizationError(500);
    preferences = initialized.data;
  }

  return {
    authUser: user,
    permissions: { canManageSecondLookCatalog: allowed.can_manage_second_look_catalog === true, canManageRadiopaedia: allowed.can_manage_radiopaedia === true },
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

/** Preserve the cookie adapter's public return shape and fresh preference contract. */
export async function ensureAuthorizedProfile(user: User, signal?: AbortSignal): Promise<AuthorizedUser> {
  const { permissions: _permissions, ...authorized } = await ensureAuthorizedMember(user, signal);
  return authorized;
}
