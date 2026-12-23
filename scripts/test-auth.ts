import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { displayName, normalizeEmail } from "../lib/auth/utils";

async function main() {
  assert.equal(normalizeEmail("  Tanner@Example.COM "), "tanner@example.com");
  assert.equal(displayName("Tanner", "Nielson"), "T. Nielson");
  assert.equal(displayName("Michael", "O'Brien"), "M. O'Brien");

  for (const route of ["review", "impression", "learn", "feedback", "preferences", "saved-topics", "saved-articles", "radiographics/search", "radiopaedia-mappings"]) {
    const source = await readFile(`app/api/${route}/route.ts`, "utf8");
    assert.match(source, /requireAuthorizedUser/);
  }

  const home = await readFile("app/page.tsx", "utf8");
  assert.match(home, /await requireAuthorizedUser\(\)/);
  assert.match(home, /if \(authorized\) redirect\("\/revisions"\)/);
  assert.match(home, /error.status === 403\) redirect\("\/access-denied"\)/);

  const betaRequest = await readFile("app/api/beta-access/route.ts", "utf8");
  assert.match(betaRequest, /status: 403/);
  assert.doesNotMatch(betaRequest, /request_beta_access|createAdminClient|allowed_users|signInWithOAuth|report_text/);

  const developerMembersRoute = await readFile("app/api/developer/members/route.ts", "utf8");
  assert.match(developerMembersRoute, /requireAuthorizedUser/);
  assert.match(developerMembersRoute, /canManageSecondLookCatalog/);
  assert.match(developerMembersRoute, /createAdminClient/);
  assert.doesNotMatch(developerMembersRoute, /report_text|clinical_history|accession_number/i);

  const developerLayout = await readFile("app/developer/layout.tsx", "utf8");
  assert.match(developerLayout, /requireAuthorizedUser/);
  assert.match(developerLayout, /canManageSecondLookCatalog/);

  const profileIndex = await readFile("app/profile/page.tsx", "utf8");
  assert.match(profileIndex, /redirect\("\/profile\/library"\)/);
  const profileLayout = await readFile("app/profile/layout.tsx", "utf8");
  assert.match(profileLayout, /requireAuthorizedUser/);
  assert.match(profileLayout, /redirect\("\/login"\)/);

  const preferencesRoute = await readFile("app/api/preferences/route.ts", "utf8");
  assert.match(preferencesRoute, /learnEnabled: z\.boolean\(\)/);
  assert.match(preferencesRoute, /learn_enabled: input\.learnEnabled/);
  assert.match(preferencesRoute, /review_mode: input\.reviewMode/);
  assert.match(preferencesRoute, /fontFamily: z\.enum\(\["inter", "ibm_plex_sans", "atkinson_hyperlegible", "neuton"\]\)/);
  assert.match(preferencesRoute, /fontSize: z\.enum\(\["small", "default", "large"\]\)/);

  const profileSettings = await readFile("components/ProfileSettings.tsx", "utf8");
  assert.doesNotMatch(profileSettings, /report_text|clinical_history|accession_number/i);
  assert.match(profileSettings, /secondLookEnabled/);
  assert.match(profileSettings, /majorEditsOnly/);
  assert.match(profileSettings, /learnEnabled/);
  assert.ok(profileSettings.indexOf('aria-labelledby="access-heading"') < profileSettings.indexOf('aria-labelledby="review-settings-heading"'), "Access must appear directly after account identity and before settings controls.");

  const styles = await readFile("app/globals.css", "utf8");
  assert.match(styles, /--becquerel-clinical-text: 14px/);
  assert.match(styles, /--becquerel-supporting-text: 14px/);
  assert.match(styles, /\.profile-sidebar \{[^}]*grid-auto-rows: 40px;[^}]*gap: 4px;/s);

  const app = await readFile("components/BecquerelApp.tsx", "utf8");
  assert.doesNotMatch(app, /localStorage|sessionStorage/);
  assert.doesNotMatch(app, /anonymousUserId/);

  const migration = await readFile("supabase/migrations/20260930140000_private_beta_auth.sql", "utf8");
  for (const table of ["allowed_users", "profiles", "user_preferences", "saved_topics", "second_look_feedback"]) {
    assert.match(migration, new RegExp(`alter table public\\.${table} enable row level security`));
  }
  assert.doesNotMatch(migration, /create policy[^;]+on public\.allowed_users/is);
  assert.match(migration, /auth\.uid\(\)\) = user_id/);
  assert.doesNotMatch(migration, /report_text|clinical_history|accession_number/i);

  const typographyMigration = await readFile("supabase/migrations/20261001110000_final_typography_fonts.sql", "utf8");
  assert.match(typographyMigration, /alter table public\.user_preferences/);
  assert.match(typographyMigration, /font_family in \('inter', 'ibm_plex_sans', 'atkinson_hyperlegible', 'neuton'\)/);
  assert.match(typographyMigration, /where font_family in \('system', 'source_sans_3'\)/);
  const initialTypographyMigration = await readFile("supabase/migrations/20261001100000_typography_preferences.sql", "utf8");
  assert.match(initialTypographyMigration, /font_size in \('small', 'default', 'large'\)/);
  assert.doesNotMatch(typographyMigration, /report_text|clinical_history|accession_number/i);

  const libraryMigration = await readFile("supabase/migrations/20261002160000_profile_library.sql", "utf8");
  assert.match(libraryMigration, /create table if not exists public\.saved_articles/);
  assert.match(libraryMigration, /references public\.radiographics_articles\(id\)/);
  assert.match(libraryMigration, /alter table public\.saved_articles enable row level security/);
  assert.match(libraryMigration, /auth\.uid\(\)\) = user_id/);
  assert.doesNotMatch(libraryMigration, /report_text|clinical_history|accession_number/i);
  const libraryPolicyMigration = await readFile("supabase/migrations/20261002161000_profile_library_update_policies.sql", "utf8");
  assert.match(libraryPolicyMigration, /Users update own saved topics/);
  assert.match(libraryPolicyMigration, /Users update own saved articles/);
  const radiopaediaMigration = await readFile("supabase/migrations/20261002170000_radiopaedia_topic_mappings.sql", "utf8");
  assert.match(radiopaediaMigration, /alter table public\.radiopaedia_topic_mappings enable row level security/);
  assert.match(radiopaediaMigration, /can_manage_radiopaedia boolean not null default false/);
  assert.doesNotMatch(radiopaediaMigration, /for (insert|update|delete) to authenticated/i);

  const env = await readFile(".env.example", "utf8");
  assert.match(env, /NEXT_PUBLIC_SUPABASE_URL=/);
  assert.match(env, /NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=/);
  assert.match(env, /SUPABASE_SERVICE_ROLE_KEY=/);
  assert.doesNotMatch(env, /NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY/);
  console.log("Auth checks passed: normalization/display name, protected APIs, RLS migration, server-only service role, and no browser preference/report persistence.");
}

main().catch((error) => { console.error("Auth checks failed.", error); process.exitCode = 1; });
