"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

type GoogleLoginButtonProps = {
  variant?: "default" | "provider";
};

export function GoogleLoginButton({ variant = "default" }: GoogleLoginButtonProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  async function login() {
    setLoading(true); setError(false);
    try {
      const { error } = await createClient().auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/auth/callback` },
      });
      if (error) throw error;
    } catch { setLoading(false); setError(true); }
  }
  if (variant === "provider") {
    return (
      <div className="google-provider-action">
        <button className="google-provider-button" type="button" disabled={loading} onClick={login}>
          <span className="google-provider-mark" aria-hidden="true">
            <svg viewBox="0 0 18 18" focusable="false">
              <path fill="#4285F4" d="M17.64 9.205c0-.638-.057-1.252-.164-1.841H9v3.482h4.844a4.14 4.14 0 0 1-1.796 2.716v2.258h2.908c1.703-1.567 2.684-3.874 2.684-6.615Z" />
              <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.258c-.806.54-1.836.859-3.048.859-2.344 0-4.329-1.586-5.037-3.715H.956v2.333C2.437 15.983 5.482 18 9 18Z" />
              <path fill="#FBBC05" d="M3.963 10.706A5.42 5.42 0 0 1 3.68 9c0-.59.103-1.166.283-1.706V4.961H.956A9 9 0 0 0 0 9c0 1.455.347 2.826.956 4.039l3.007-2.333Z" />
              <path fill="#EA4335" d="M9 3.579c1.321 0 2.508.455 3.44 1.346l2.582-2.581C13.464.892 11.426 0 9 0 5.482 0 2.437 2.017.956 4.961l3.007 2.333C4.671 5.164 6.656 3.579 9 3.579Z" />
            </svg>
          </span>
          <span>{loading ? "Redirecting…" : "Google"}</span>
        </button>
        {error && <p className="public-auth-error">Unable to start sign-in. Please try again.</p>}
      </div>
    );
  }
  return <div className="login-actions"><button className="primary-button landing-button" type="button" disabled={loading} onClick={login}>{loading ? "Redirecting…" : "Continue with Google"}</button>{error && <p className="auth-error">Unable to start sign-in. Please try again.</p>}</div>;
}
