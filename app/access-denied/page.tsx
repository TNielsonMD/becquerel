import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default function AccessDeniedPage() {
  async function signOut() {
    "use server";
    const supabase = await createClient();
    await supabase.auth.signOut();
    redirect("/");
  }
  return <main className="landing"><div className="landing-card compact"><h1>Access not approved</h1><p>Becquerel is currently limited to approved users.</p><form action={signOut}><button className="secondary-button landing-button">Return home</button></form></div></main>;
}
