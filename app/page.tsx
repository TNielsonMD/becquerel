import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthorizationError, requireAuthorizedUser } from "@/lib/auth/authorized-user";
import { PublicHome } from "@/components/landing/PublicHome";
import { siteURL } from "@/lib/site-url";

export const dynamic = "force-dynamic";

const title = "Becquerel | AI workspace for radiologists";
const description = "Turn radiology findings into a draft impression, review the report, ask Becqi a question and save case-linked reading. Try a liver MRI case.";

export const metadata: Metadata = {
  title, description, metadataBase: siteURL,
  alternates: { canonical: "/" },
  openGraph: { title, description, url: "/", type: "website", siteName: "Becquerel",
    images: [{ url: "/brand/mark.webp", alt: "Becquerel" }] },
  twitter: { card: "summary", title, description, images: ["/brand/mark.webp"] },
};

export default async function LandingPage() {
  let authorized = false;
  try {
    await requireAuthorizedUser();
    authorized = true;
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 403) redirect("/access-denied");
    if (!(error instanceof AuthorizationError) || error.status === 500) redirect("/auth-error");
  }
  if (authorized) redirect("/revisions");

  const website = { "@context": "https://schema.org", "@type": "WebSite", name: "Becquerel", url: siteURL.href, description };
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(website).replace(/</g, "\\u003c") }} />
    <PublicHome />
  </>;
}
