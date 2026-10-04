import Link from "next/link";
export default function AuthErrorPage() { return <main className="landing"><div className="landing-card compact"><h1>Becquerel is temporarily unavailable</h1><p>Authentication or account setup could not be completed. Please try again shortly.</p><Link href="/login" className="secondary-button landing-button">Try again</Link></div></main>; }
