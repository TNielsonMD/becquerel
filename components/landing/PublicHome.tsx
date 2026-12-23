import Image from "next/image";
import { ArrowUp } from "lucide-react";
import { MobileMenu, NavLinks } from "./Controls";
import { SampleReport } from "./SampleReport";
import { Personalization } from "./Personalization";
import { FAQ5 } from "./FAQ5";
import s from "./landing.module.css";

function Wordmark() {
  return <a href="#top" aria-label="Becquerel home" className={s.brand}>
    <Image src="/brand/mark.webp" width={38} height={38} alt="" unoptimized />
    Becquerel
  </a>;
}

export function PublicHome() {
  return <div id="top" className={s.page}>
    <a className={s.skip} href="#main">Skip to content</a>
    <header className={s.header}>
      <div className={s.wrap}>
        <Wordmark />
        <nav className={s.desktop} aria-label="Main"><NavLinks /></nav>
        <div className={s.account}>
          <a className={s.login} href="/login">Log in</a>
          <MobileMenu />
        </div>
      </div>
    </header>
    <main id="main" tabIndex={-1}>
      <SampleReport />
      <Personalization />
      <FAQ5 />
    </main>
    <footer className={s.footer}>
      <div className={s.wrap}>
        <Wordmark />
        <a href="/login">Log in</a>
        <a href="#top">Back to top <ArrowUp size={15}/></a>
      </div>
    </footer>
  </div>;
}
