import { redirect } from "next/navigation";
import { GoogleLoginButton } from "@/components/GoogleLoginButton";
import { AuthorizationError, requireAuthorizedUser } from "@/lib/auth/authorized-user";

export const dynamic = "force-dynamic";
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const query = await searchParams;
  let authorized = false;
  try { await requireAuthorizedUser(); authorized = true; }
  catch (error) {
    if (error instanceof AuthorizationError && error.status === 403) redirect("/access-denied");
    if (!(error instanceof AuthorizationError) || error.status === 500) redirect("/auth-error");
  }
  if (authorized) redirect("/revisions");
  return <main className="landing"><div className="landing-card compact"><h1>Welcome to Becquerel</h1><p>Sign in with your approved Google account.</p>{query.error && <p className="auth-error">Sign-in could not be completed. Please try again.</p>}<GoogleLoginButton /></div></main>;
}
