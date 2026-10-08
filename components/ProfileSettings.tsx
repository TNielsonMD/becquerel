"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, LogOut, Palette, Settings2, ShieldCheck, Type, UserRound } from "lucide-react";
import Link from "next/link";
import { Header } from "@/components/Header";
import { TypographyControls } from "@/components/TypographyControls";
import { ExitImpressionOnlyDialog } from "@/components/ExitImpressionOnlyDialog";
import { ProfileNavigation } from "@/components/ProfileNavigation";
import { createClient } from "@/lib/supabase/client";
import type { UserPreferences } from "@/lib/auth/authorized-user";
import { DEFAULT_TYPOGRAPHY, type ThemeName } from "@/lib/types";

type Props = {
  displayName: string;
  email: string;
  authenticationMethod: string | null;
  initialPreferences: UserPreferences;
  onPreferencesChange?: (preferences: UserPreferences) => void;
};

type SaveState = "idle" | "saving" | "saved" | "error";

const themes: { value: ThemeName; label: string; description: string }[] = [
  { value: "light", label: "Light", description: "Bright, high-contrast workspace" },
  { value: "refined-blue", label: "Refined Blue", description: "Becquerel's default dark theme" },
  { value: "monochromatic", label: "Monochromatic", description: "Neutral grayscale dark theme" },
  { value: "warm", label: "Warm", description: "Dark theme with warm accents" },
];

export function ProfileSettings({ displayName, email, authenticationMethod, initialPreferences, onPreferencesChange }: Props) {
  const [preferences, setPreferences] = useState({ ...initialPreferences, typography: initialPreferences.typography ?? DEFAULT_TYPOGRAPHY });
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [pendingFeature, setPendingFeature] = useState<"Second Look" | "Edits" | "Learn" | null>(null);
  const requestId = useRef(0);

  useEffect(() => {
    document.documentElement.dataset.theme = preferences.theme;
  }, [preferences.theme]);

  async function updatePreferences(next: UserPreferences) {
    const previous = preferences;
    const id = ++requestId.current;
    setPreferences(next);
    onPreferencesChange?.(next);
    setSaveState("saving");
    try {
      const response = await fetch("/api/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          theme: next.theme,
          secondLookEnabled: next.options.secondLook,
          majorEditsOnly: next.options.majorEditsOnly,
          learnEnabled: next.learnEnabled,
          reviewMode: next.reviewMode,
          ...next.typography,
        }),
      });
      if (!response.ok) throw new Error("Preference save failed");
      if (id === requestId.current) {
        setSaveState("saved");
        window.setTimeout(() => setSaveState(current => current === "saved" ? "idle" : current), 1800);
      }
    } catch {
      if (id === requestId.current) {
        setPreferences(previous);
        onPreferencesChange?.(previous);
        setSaveState("error");
      }
    }
  }

  async function signOut() {
    await createClient().auth.signOut();
    window.location.assign("/");
  }

  function continueFeatureIntent() {
    if (!pendingFeature) return;
    const feature = pendingFeature;
    setPendingFeature(null);
    void updatePreferences({
      ...preferences,
      reviewMode: "full",
      options: {
        ...preferences.options,
        ...(feature === "Second Look" ? { secondLook: true } : {}),
        ...(feature === "Edits" ? { majorEditsOnly: true } : {}),
      },
      learnEnabled: feature === "Learn" ? true : preferences.learnEnabled,
    });
  }

  return (
    <main className="app-shell profile-shell" data-font-family={preferences.typography.fontFamily} data-font-size={preferences.typography.fontSize}>
      <Header page="profile" learnEnabled={preferences.learnEnabled && preferences.reviewMode === "full"} displayName={displayName} />
      <div className="profile-account-layout">
      <ProfileNavigation active="settings" />
      <div className="profile-page compact-settings-page">
        <Link className="profile-back-link profile-return-link" href="/revisions"><ArrowLeft size={15} /> Return to app</Link>
        <div className="profile-heading">
          <div><h1>Settings</h1><p>Manage your account and persistent Becquerel preferences.</p></div>
          <div className={`save-indicator ${saveState}`} role="status" aria-live="polite">
            {saveState === "saving" && "Saving…"}
            {saveState === "saved" && <><Check size={14} /> Saved</>}
            {saveState === "error" && "Could not save. Try again."}
          </div>
        </div>

        <div className="settings-surface">
          <section className="settings-section account-section" aria-labelledby="account-heading">
            <div className="section-label"><UserRound size={17} /><h2 id="account-heading">Account</h2></div>
            <div className="account-compact-row">
              <span className="account-avatar"><UserRound size={19} /></span>
              <div className="account-copy"><strong>{displayName}</strong><span>{email}</span>{authenticationMethod && <small><ShieldCheck size={13} /> Signed in with {authenticationMethod}</small>}</div>
              <button className="quiet-action" type="button" onClick={signOut}><LogOut size={14} /> Sign out</button>
            </div>
          </section>

          <section className="settings-section access-section" aria-labelledby="access-heading">
            <div className="section-label"><ShieldCheck size={17} /><h2 id="access-heading">Access</h2></div>
            <div className="beta-access"><div><strong>Private Beta</strong><span>Approved access to the current Becquerel private beta.</span></div><span className="status-pill">Active</span></div>
          </section>

          <section className="settings-section" aria-labelledby="review-settings-heading">
            <div className="section-label"><Settings2 size={17} /><div><h2 id="review-settings-heading">Review settings</h2><p>Choose which tools appear in your review workspace.</p></div></div>
            <div className="setting-list">
              <SettingSwitch label="Impression Only" description="Generate a proposed impression with a narrow contradiction check." checked={preferences.reviewMode === "impression_only"} onChange={checked => updatePreferences({ ...preferences, reviewMode: checked ? "impression_only" : "full" })} />
              <SettingSwitch label="Second Look" description="Show targeted image-review prompts." checked={preferences.reviewMode === "full" && preferences.options.secondLook} effectivelyDisabled={preferences.reviewMode === "impression_only"} onChange={checked => preferences.reviewMode === "impression_only" ? setPendingFeature("Second Look") : updatePreferences({ ...preferences, options: { ...preferences.options, secondLook: checked } })} />
              <SettingSwitch label="Edits" description="Show meaningful Findings and report-integrity edits." checked={preferences.reviewMode === "full" && preferences.options.majorEditsOnly} effectivelyDisabled={preferences.reviewMode === "impression_only"} onChange={checked => preferences.reviewMode === "impression_only" ? setPendingFeature("Edits") : updatePreferences({ ...preferences, options: { ...preferences.options, majorEditsOnly: checked } })} />
              <SettingSwitch label="Learn" description="Make related educational topics available after review." checked={preferences.reviewMode === "full" && preferences.learnEnabled} effectivelyDisabled={preferences.reviewMode === "impression_only"} onChange={checked => preferences.reviewMode === "impression_only" ? setPendingFeature("Learn") : updatePreferences({ ...preferences, learnEnabled: checked })} />
            </div>
            {preferences.reviewMode === "impression_only" && <p id="impression-only-settings-note" className="settings-mode-helper">Impression Only disables other review tools for faster generation. Select one to return to Full Review.</p>}
          </section>

          <section className="settings-section" aria-labelledby="appearance-heading">
            <div className="section-label"><Palette size={17} /><div><h2 id="appearance-heading">Appearance</h2><p>Select one of the themes already available in Becquerel.</p></div></div>
            <fieldset className="theme-options compact-theme-options"><legend className="sr-only">Theme</legend>{themes.map(theme => (
              <label className={`theme-option ${preferences.theme === theme.value ? "selected" : ""}`} key={theme.value}>
                <input type="radio" name="theme" value={theme.value} checked={preferences.theme === theme.value} onChange={() => updatePreferences({ ...preferences, theme: theme.value })} />
                <span className={`theme-swatch ${theme.value}`} aria-hidden="true" />
                <span><strong>{theme.label}</strong></span>
                {preferences.theme === theme.value && <Check size={16} className="theme-check" />}
              </label>
            ))}</fieldset>
          </section>

          <section className="settings-section" aria-labelledby="typography-heading">
            <div className="section-label"><Type size={17} /><div><h2 id="typography-heading">Typography</h2><p>Choose the font and text size used throughout Becquerel.</p></div></div>
            <TypographyControls value={preferences.typography} onChange={typography => updatePreferences({ ...preferences, typography })} />
          </section>

        </div>
      </div>
      </div>
      {pendingFeature && <ExitImpressionOnlyDialog feature={pendingFeature} onCancel={() => setPendingFeature(null)} onContinue={continueFeatureIntent} />}
    </main>
  );
}

function SettingSwitch({ label, description, checked, onChange, effectivelyDisabled = false }: { label: string; description: string; checked: boolean; onChange: (checked: boolean) => void; effectivelyDisabled?: boolean }) {
  return (
    <div className={`setting-row ${effectivelyDisabled ? "effectively-disabled" : ""}`} aria-disabled={effectivelyDisabled}>
      <div><label htmlFor={`setting-${label.toLowerCase().replaceAll(" ", "-")}`}>{label}</label><p>{description}</p></div>
      <button id={`setting-${label.toLowerCase().replaceAll(" ", "-")}`} className={`switch ${checked ? "on" : ""}`} type="button" role="switch" aria-checked={checked} aria-describedby={effectivelyDisabled ? "impression-only-settings-note" : undefined} onClick={() => onChange(!checked)}><span /></button>
    </div>
  );
}
