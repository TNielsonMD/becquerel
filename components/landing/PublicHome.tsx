import Image from "next/image";
import { ArrowUp, Plus } from "lucide-react";
import { AccessButton, AccessProvider, MobileMenu, NavLinks } from "./Controls";
import { SampleReport } from "./SampleReport";
import s from "./landing.module.css";

const questions = [
  ["Who can request access?", "The private beta is open to requests from radiologists and radiology residents. Submit the email address you use for Google sign-in. Each request is reviewed individually."],
  ["Does Becquerel read images?", "Becquerel reviews your report text. You interpret the images, verify any discrepancies, and decide which changes to keep."],
  ["Can I draft just the impression?", "Yes. Impression Only drafts a prioritized impression and can flag major contradictions. Full Review adds Second Look, suggested edits, and case-linked teaching."],
  ["Can Becqi change my report?", "Becqi can explain a finding, suggest wording, and find relevant articles. You review the suggestions and decide what goes into the report."],
  ["What stays in my Library?", "With an account, you can save teaching topics and article references for later. Library saves exclude the report and the chat. In this demo, saves last until you reload the page."],
  ["Can I try it without an account?", "Yes. The walkthrough uses fictional reports and prepared responses. Switch cases, compare modes, apply or undo changes, and try saving a paper. No upload is needed."],
];

function Wordmark() {
  return <a href="#top" aria-label="Becquerel home" className={s.brand}>
    <Image src="/brand/mark.webp" width={38} height={38} alt="" unoptimized />
    Becquerel
  </a>;
}

export function PublicHome() {
  return <div id="top" className={s.page}>
    <AccessProvider>
      <a className={s.skip} href="#main">Skip to content</a>
      <header className={s.header}>
        <div className={s.wrap}>
          <Wordmark />
          <nav className={s.desktop} aria-label="Main"><NavLinks /></nav>
          <div className={s.account}>
            <a className={s.login} href="/login">Log in</a>
            <AccessButton compact />
            <MobileMenu />
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        <SampleReport />
        <section id="questions" className={s.questions} aria-labelledby="faq-title">
          <div className={s.wrap}>
            <div><h2 id="faq-title">Private beta</h2><AccessButton /></div>
            <div className={s.disclosures}>
              {questions.map(([title, answer]) => <details key={title}>
                <summary>{title}<Plus size={18} aria-hidden="true"/></summary>
                <p>{answer}</p>
              </details>)}
            </div>
          </div>
        </section>
      </main>
      <footer className={s.footer}>
        <div className={s.wrap}>
          <Wordmark />
          <a href="/login">Log in</a>
          <a href="#top">Back to top <ArrowUp size={15}/></a>
        </div>
      </footer>
    </AccessProvider>
  </div>;
}
