"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import { GoogleLoginButton } from "@/components/GoogleLoginButton";

type LandingAuthMenuProps = {
  label: string;
  variant: "hero" | "mobile" | "nav-login" | "nav-signup";
};

export function LandingAuthMenu({ label, variant }: LandingAuthMenuProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function closeOnOutsideClick(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  const triggerClass = variant === "hero"
    ? "public-primary-cta"
    : variant === "nav-login"
      ? "public-nav-login"
      : variant === "nav-signup"
        ? "public-nav-signup"
        : "public-mobile-auth-trigger";

  return (
    <div className={`public-auth-menu ${variant} ${open ? "open" : ""}`} ref={rootRef}>
      <button
        className={triggerClass}
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        aria-haspopup="dialog"
        onClick={() => setOpen((current) => !current)}
      >
        <span>{label}</span>
        {variant === "hero"
          ? <ArrowRight className="public-auth-trigger-icon" aria-hidden="true" size={24} />
          : <ChevronDown className="public-auth-trigger-icon" aria-hidden="true" size={16} />}
      </button>

      {open && (
        <div className="public-auth-popover" id={menuId} role="dialog" aria-label="Login options">
          <p>Log in with:</p>
          <GoogleLoginButton variant="provider" />
        </div>
      )}
    </div>
  );
}
