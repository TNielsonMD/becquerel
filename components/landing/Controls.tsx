"use client";

import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import s from "./landing.module.css";

export function NavLinks() {
  return <>
    <a href="#becqi">Clinical Assistant</a>
    <a href="#learn">Case-Based Learning</a>
    <a href="#second-look">Second Look</a>
    <a href="#personalization">Personalization</a>
    <a href="#questions">FAQ</a>
  </>;
}

export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function dismiss(e: Event) {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        root.current?.querySelector("button")?.focus();
      }
    }
    document.addEventListener("focusin", dismiss);
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return <div className={s.mobile} ref={root}>
    <button type="button" aria-label={open ? "Close menu" : "Open menu"} aria-controls="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
      {open ? <X/> : <Menu/>}
    </button>
    <nav id="menu" hidden={!open} aria-label="Mobile" onClick={() => setOpen(false)}>
      <NavLinks />
    </nav>
  </div>;
}
