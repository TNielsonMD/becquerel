import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  BrainCircuit,
  ChevronRight,
  CirclePlay,
  FileText,
  Menu,
  Search,
} from "lucide-react";
import { LandingAuthMenu } from "@/components/LandingAuthMenu";
import { AuthorizationError, requireAuthorizedUser } from "@/lib/auth/authorized-user";

export const dynamic = "force-dynamic";

const features = [
  {
    title: "Second Looks",
    description: "Targeted, high-yield prompts",
    icon: Search,
  },
  {
    title: "Meaningful Edits",
    description: "Catch important issues",
    icon: FileText,
  },
  {
    title: "Learn as You Go",
    description: "Curated radiology resources",
    icon: BrainCircuit,
  },
] as const;

const navigation = [
  { label: "Features", href: "#features" },
  { label: "Learn", href: "#learn" },
  { label: "Pricing", href: "#beta" },
] as const;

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

  return (
    <main className="public-landing">
      <div className="public-landing-background" aria-hidden="true" />
      <div className="public-landing-glow" aria-hidden="true" />

      <header className="public-landing-header">
        <Link className="public-landing-brand" href="/" aria-label="Becquerel home">
          <Image
            className="public-landing-logo"
            src="/brand/becquerel-mark.png"
            width={48}
            height={48}
            priority
            alt="Becquerel diamond logo"
          />
          <span>Becquerel</span>
        </Link>

        <nav className="public-landing-nav" aria-label="Primary navigation">
          {navigation.map((item) => (
            <a key={item.label} href={item.href}>{item.label}</a>
          ))}
          <LandingAuthMenu label="Log in" variant="nav-login" />
          <LandingAuthMenu label="Sign up" variant="nav-signup" />
        </nav>

        <details className="public-mobile-menu">
          <summary aria-label="Open navigation menu">
            <Menu aria-hidden="true" size={30} strokeWidth={1.7} />
          </summary>
          <nav aria-label="Mobile navigation">
            {navigation.map((item) => (
              <a key={item.label} href={item.href}>{item.label}</a>
            ))}
            <LandingAuthMenu label="Log in / Sign up" variant="mobile" />
          </nav>
        </details>
      </header>

      <section className="public-hero" aria-labelledby="public-hero-title">
        <div className="public-hero-copy">
          <p className="public-eyebrow">Radiology. Amplified.</p>
          <h1 id="public-hero-title">
            <span>Same workflow.</span>
            <strong>A sharper second look.</strong>
          </h1>
          <p className="public-hero-description">
            Becquerel helps you catch meaningful issues, uncover high-yield associations,
            and refine your final impression — so you can report with more confidence,
            and learn along the way.
          </p>

          <div className="public-hero-actions">
            <a className="public-secondary-cta" href="#features">
              <CirclePlay aria-hidden="true" size={27} />
              Watch demo
            </a>
          </div>
          <p className="public-beta-note" id="beta">Private beta <span aria-hidden="true">·</span> approved users only</p>
        </div>
      </section>

      <section className="public-features" id="features" aria-label="Becquerel features">
        {features.map((feature, index) => {
          const Icon = feature.icon;
          return (
            <article className="public-feature" id={index === 2 ? "learn" : undefined} key={feature.title}>
              <span className="public-feature-icon" aria-hidden="true">
                <Icon size={31} strokeWidth={1.8} />
              </span>
              <span className="public-feature-copy">
                <strong>{feature.title}</strong>
                <span>{feature.description}</span>
              </span>
              <ChevronRight className="public-feature-chevron" aria-hidden="true" size={24} />
            </article>
          );
        })}
      </section>
    </main>
  );
}
