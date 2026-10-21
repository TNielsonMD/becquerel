import "server-only";

import { createClient, isAuthApiError, isAuthRetryableFetchError, type User, type UserResponse } from "@supabase/supabase-js";
import { authenticationFetch, checkAuthenticationCancellation } from "./cancellation";
import { publicSupabaseConfig } from "@/lib/supabase/config";
import { ensureAuthorizedMember, ensureAuthorizedProfile, AuthorizationError, type AuthorizedUser, type AuthorizedMember } from "./authorization-policy";
import { canManageSecondLookCatalog } from "@/lib/second-look/catalog";
import { canManageRadiopaedia } from "@/lib/radiopaedia/topicMapping";

export type BearerFailure = "missing_credentials" | "malformed_credentials" | "invalid_token" | "membership_denied" | "permission_denied" | "provider_unavailable" | "authorization_failed" | "authentication_cancelled";

export class BearerAuthorizationError extends Error {
  constructor(public readonly code: BearerFailure, public readonly status: 401 | 403 | 500 | 503) {
    super("Access unavailable.");
    this.name = "BearerAuthorizationError";
  }
}

export type BearerAuthorizedUser = AuthorizedMember;

// Server composition only: dependencies never come from an HTTP request.
export type BearerDependencies = {
  // Optional combined server policy avoids redundant permission round trips.
  authorizeMember?: (user: User, signal?: AbortSignal) => Promise<BearerAuthorizedUser>;
  verifyToken: (token: string, signal?: AbortSignal) => Promise<UserResponse>;
  authorizeUser: (user: User, signal?: AbortSignal) => Promise<AuthorizedUser>;
  developerPermission: (email: string, signal?: AbortSignal) => Promise<boolean>;
  mappingPermission: (email: string, signal?: AbortSignal) => Promise<boolean>;
};

export function extractBearerToken(header: string | null): string {
  if (header === null || header === "") throw new BearerAuthorizationError("missing_credentials", 401);
  // Bounded RFC 6750 token syntax; no comma/duplicate credentials, padding
  // whitespace, cookies, or alternate credential sources. Scheme is case insensitive.
  if (header.length > 16384 || header.trim() !== header || !/^Bearer [A-Za-z0-9\-._~+/]+=*$/i.test(header)) {
    throw new BearerAuthorizationError("malformed_credentials", 401);
  }
  return header.slice(7);
}

/** Explicit getUser(jwt) uses the configured Auth server, never a decoded claim. */
export async function verifySupabaseAccessToken(token: string, signal?: AbortSignal): Promise<UserResponse> {
  checkAuthenticationCancellation(signal);
  const { url, key } = publicSupabaseConfig();
  // The admin helper can prefer SUPABASE_URL. Fail closed if that would authorize
  // against a different project from the one verifying the access token.
  if (process.env.SUPABASE_URL && new URL(process.env.SUPABASE_URL).origin !== new URL(url).origin) {
    throw new Error("Supabase project configuration mismatch.");
  }
  const client = createClient(url, key, { auth: {
    persistSession: false, autoRefreshToken: false, detectSessionInUrl: false,
  }, ...(signal ? { global: { fetch: authenticationFetch(signal) } } : {}) });
  return client.auth.getUser(token);
}

const productionDependencies: BearerDependencies = {
  verifyToken: verifySupabaseAccessToken,
  authorizeMember: ensureAuthorizedMember,
  authorizeUser: ensureAuthorizedProfile,
  developerPermission: canManageSecondLookCatalog,
  mappingPermission: canManageRadiopaedia,
};

/** Accept a Web Request's headers.get('authorization'); no request-body identity. */
export async function requireBearerAuthorizedUser(
  authorization: string | null,
  dependencies: BearerDependencies = productionDependencies,
  signal?: AbortSignal,
): Promise<BearerAuthorizedUser> {
  const active = () => { if (signal?.aborted) throw new BearerAuthorizationError("authentication_cancelled", 503); };
  active();
  const token = extractBearerToken(authorization);
  let result: UserResponse;
  try {
    result = await dependencies.verifyToken(token, signal);
  } catch (error) {
    active();
    if (isAuthRetryableFetchError(error)) throw new BearerAuthorizationError("provider_unavailable", 503);
    throw new BearerAuthorizationError("authorization_failed", 500);
  }
  active();
  const error = result?.error;
  if (error) {
    if (isAuthRetryableFetchError(error) || (isAuthApiError(error) && (error.status >= 500 || error.status === 429))) {
      throw new BearerAuthorizationError("provider_unavailable", 503);
    }
    if (isAuthApiError(error) && [400, 401, 403, 422].includes(error.status)) {
      throw new BearerAuthorizationError("invalid_token", 401);
    }
    throw new BearerAuthorizationError("authorization_failed", 500);
  }
  const user = result?.data?.user;
  if (!user || typeof user.id !== "string" || !user.id || typeof user.email !== "string" || !user.email.trim()) {
    throw new BearerAuthorizationError("invalid_token", 401);
  }
  try {
    if (dependencies.authorizeMember) {
      const authorized = await dependencies.authorizeMember(user, signal);
      active();
      return { ...authorized, permissions: {
        canManageSecondLookCatalog: authorized.permissions.canManageSecondLookCatalog === true,
        canManageRadiopaedia: authorized.permissions.canManageRadiopaedia === true,
      } };
    }
    const authorized = await dependencies.authorizeUser(user, signal);
    active();
    // Finish each lookup before starting the next: a throwing dependency must not
    // leave a sibling privileged operation running after authorization has failed.
    const developer = await dependencies.developerPermission(authorized.profile.email, signal);
    active();
    const mapping = await dependencies.mappingPermission(authorized.profile.email, signal);
    active();
    return { ...authorized, permissions: { canManageSecondLookCatalog: developer === true, canManageRadiopaedia: mapping === true } };
  } catch (error) {
    active();
    if (error instanceof AuthorizationError) {
      throw new BearerAuthorizationError(error.status === 403 ? "membership_denied" : "authorization_failed", error.status === 403 ? 403 : 500);
    }
    throw new BearerAuthorizationError("authorization_failed", 500);
  }
}

export function requireBearerPermission(user: BearerAuthorizedUser, permission: keyof BearerAuthorizedUser["permissions"]): void {
  if (user.permissions[permission] !== true) throw new BearerAuthorizationError("permission_denied", 403);
}

/** ownerUserId must be loaded from server-side resource state, never request input. */
export function requireBearerResourceOwner(user: BearerAuthorizedUser, ownerUserId: string): void {
  if (user.authUser.id !== ownerUserId) throw new BearerAuthorizationError("permission_denied", 403);
}
