"use client";

import { createContext, useContext, type ReactNode, useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Check, Menu, X } from "lucide-react";
import s from "./landing.module.css";

export function NavLinks() {
  return <>
    <a href="#sample">Interactive demo</a>
    <a href="#becqi">Ask Becqi</a>
    <a href="#learn">Learn</a>
    <a href="#second-look">Second Look</a>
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
      <a className={s.menuLogin} href="/login">Log in</a>
    </nav>
  </div>;
}

type State = "idle" | "pending" | "complete" | "error";

const OpenAccess = createContext<() => void>(() => {});

export function AccessButton({ compact = false }: { compact?: boolean }) {
  const open = useContext(OpenAccess);
  return <button type="button" className={compact ? s.compact : s.primary} aria-haspopup="dialog" onClick={open}>
    Request access
  </button>;
}

export function AccessProvider({ children }: { children: ReactNode }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<State>("idle");
  const [error, setError] = useState("");
  const title = state === "complete" ? "Request received" : "Request access";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === "pending") return;
    setState("pending");
    const email = new FormData(event.currentTarget).get("email");
    try {
      const response = await fetch("/api/beta-access", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }),
      });
      const result = await response.json();
      if (response.ok && result.ok) {
        setState("complete");
        return;
      }
      setError(result.error || "Please try again later.");
    } catch {
      setError("Couldn’t connect. Check your connection and try again.");
    }
    setState("error");
  }
  function open() {
    if (state === "error") setState("idle");
    modal.current?.showModal();
    modal.current?.querySelector("input")?.focus();
  }
  return <OpenAccess.Provider value={open}>
    {children}
    <dialog ref={modal} className={s.modal} aria-label={title} onClick={e=>{
      if (e.target === e.currentTarget) modal.current?.close();
    }}>
      <div>
        <button type="button" className={s.close} aria-label="Close" onClick={()=>modal.current?.close()}><X size={20}/></button>
        <p className={s.beta}>Private beta</p>
        <h2 aria-live="polite">{title}</h2>
        {state === "complete" ? <>
          <p>Your request is in the review queue. Access requires approval before you can log in.</p>
          <button type="button" className={s.primary} onClick={()=>modal.current?.close()}><Check size={19}/>Done</button>
        </> : <>
          <p>Use the Google account you plan to sign in with. We review each request individually.</p>
          <form onSubmit={submit}>
            <label>Email address
              <input type="email" name="email" required maxLength={254} autoComplete="email" placeholder="you@hospital.org" readOnly={state === "pending"} />
            </label>
            {state === "error" && <p className={s.error} role="alert">{error}</p>}
            <button type="submit" className={s.primary} disabled={state === "pending"}>
              {state === "pending" ? "Sending…" : "Send request"} <ArrowRight size={18}/>
            </button>
          </form>
        </>}
      </div>
    </dialog>
  </OpenAccess.Provider>;
}
