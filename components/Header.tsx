"use client";

import Image from "next/image";
import Link from "next/link";
import { Settings, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useWorkspaceMemory } from './WorkspaceMemory';
import { TypographyControls } from "@/components/TypographyControls";
import type { ReviewMode, ThemeName, ReviewOptions, TypographyPreferences } from "@/lib/types";

type BaseProps = {
  learnEnabled: boolean;
  displayName: string;
};

type WorkspaceProps = BaseProps & {
  page?: "workspace";
  activeTab: "revisions" | "learn";
  onTabChange: (tab: "revisions" | "learn") => void;
  theme: ThemeName;
  onThemeChange: (theme: ThemeName) => void;
  options: ReviewOptions;
  onOptionsChange: (options: ReviewOptions) => void;
  reviewMode: ReviewMode;
  onReviewModeChange: (mode: ReviewMode) => void;
  onFeatureIntent: (feature: "Second Look" | "Edits" | "Learn") => void;
  onLearnEnabledChange: (enabled: boolean) => void;
  typography: TypographyPreferences;
  onTypographyChange: (typography: TypographyPreferences) => void;
};

type ProfileProps = BaseProps & { page: "profile" };
type Props = WorkspaceProps | ProfileProps;

export function Header(props: Props) {
  const memory = useWorkspaceMemory();
  const settingsTrigger = useRef<HTMLButtonElement>(null);
  const profileTrigger = useRef<HTMLButtonElement>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsMenuEntered, setSettingsMenuEntered] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileMenuEntered, setProfileMenuEntered] = useState(false);

  useEffect(() => {
    if (!settingsOpen && !profileOpen) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      if (settingsOpen) { setSettingsOpen(false); settingsTrigger.current?.focus(); }
      if (profileOpen) { setProfileOpen(false); profileTrigger.current?.focus(); }
    };
    document.addEventListener('keydown', dismiss);
    return () => document.removeEventListener('keydown', dismiss);
  }, [settingsOpen, profileOpen]);
  function toggleSettings() {
    setProfileOpen(false);
    setSettingsOpen(!settingsOpen);
    setSettingsMenuEntered(false);
  }

  function leaveSettingsRegion() {
    if (!settingsMenuEntered) return;
    setSettingsOpen(false);
    setSettingsMenuEntered(false);
  }

  function toggleProfile() {
    setSettingsOpen(false);
    setProfileOpen(!profileOpen);
    setProfileMenuEntered(false);
  }

  function leaveProfileRegion() {
    if (!profileMenuEntered) return;
    setProfileOpen(false);
    setProfileMenuEntered(false);
  }
  async function signOut() {
    await createClient().auth.signOut();
    memory?.clear();
    window.location.assign("/");
  }
  return (
    <header className="app-header">
      <Link className="brand" href="/revisions" aria-label="Becquerel home"><Image className="brand-logo" src="/brand/becquerel-mark.png" width={31} height={31} alt="" priority /><span>BECQUEREL</span></Link>
      <nav className="main-tabs" aria-label="Primary">
        {props.page === "profile" ? <>
          <Link className="tab" href="/revisions">Review</Link>
          {props.learnEnabled && <Link className="tab" href="/revisions?tab=learn">Learn</Link>}
        </> : <>
          <button className={props.activeTab === "revisions" ? "tab active" : "tab"} aria-current={props.activeTab === "revisions" ? "page" : undefined} onClick={() => props.onTabChange("revisions")}>Review</button>
          {props.learnEnabled && props.reviewMode === "full" && <button className={props.activeTab === "learn" ? "tab active" : "tab"} aria-current={props.activeTab === "learn" ? "page" : undefined} onClick={() => props.onTabChange("learn")}>Learn</button>}
        </>}
      </nav>
      <div className="header-actions">
        {props.page !== "profile" && <div className={`options-menu ${settingsOpen ? "open" : ""}`} data-menu-entered={settingsMenuEntered} onMouseLeave={leaveSettingsRegion}>
          <button ref={settingsTrigger} className="header-menu-trigger settings-trigger" type="button" aria-label="Settings" aria-expanded={settingsOpen} onClick={toggleSettings}><Settings size={20} /></button>
          <div className="options-popover" aria-hidden={!settingsOpen} onMouseEnter={() => settingsOpen && setSettingsMenuEntered(true)}>
            <span className="settings-hover-bridge" aria-hidden="true" />
            <div className="options-section"><strong>Review</strong>
              <label><input type="checkbox" checked={props.reviewMode === "impression_only"} onChange={(e) => props.onReviewModeChange(e.target.checked ? "impression_only" : "full")} /> Impression Only</label>
              <label className={props.reviewMode === "impression_only" ? "effectively-disabled" : ""} aria-disabled={props.reviewMode === "impression_only"}><input type="checkbox" checked={props.reviewMode === "full" && props.options.secondLook} onChange={(e) => props.reviewMode === "impression_only" ? props.onFeatureIntent("Second Look") : props.onOptionsChange({ ...props.options, secondLook: e.target.checked })} /> Second Look</label>
              <label className={props.reviewMode === "impression_only" ? "effectively-disabled" : ""} aria-disabled={props.reviewMode === "impression_only"}><input type="checkbox" checked={props.reviewMode === "full" && props.options.majorEditsOnly} onChange={(e) => props.reviewMode === "impression_only" ? props.onFeatureIntent("Edits") : props.onOptionsChange({ ...props.options, majorEditsOnly: e.target.checked })} /> Edits</label>
              <label className={props.reviewMode === "impression_only" ? "effectively-disabled" : ""} aria-disabled={props.reviewMode === "impression_only"}><input type="checkbox" checked={props.reviewMode === "full" && props.learnEnabled} onChange={(e) => props.reviewMode === "impression_only" ? props.onFeatureIntent("Learn") : props.onLearnEnabledChange(e.target.checked)} /> Learn</label>
              {props.reviewMode === "impression_only" && <small className="mode-helper">Impression Only disables other review tools for faster generation.</small>}
            </div>
            <div className="options-section"><strong>Appearance</strong>
              <select value={props.theme} onChange={(e) => props.onThemeChange(e.target.value as ThemeName)}>
                <option value="light">Light</option>
                <option value="refined-blue">Refined Blue</option>
                <option value="monochromatic">Monochromatic</option>
                <option value="warm">Warm</option>
              </select>
            </div>
            <div className="options-section"><strong>Typography</strong>
              <TypographyControls value={props.typography} onChange={props.onTypographyChange} compact />
            </div>
            <div className="options-section"><strong>Workspace preferences</strong><small>Quick controls update your saved preferences.</small><Link className="secondary-button" href="/profile/settings">All settings</Link></div>
          </div>
        </div>}
        <div className={`profile-menu ${profileOpen ? "open" : ""}`} data-menu-entered={profileMenuEntered} onMouseLeave={leaveProfileRegion}>
          <button ref={profileTrigger} type="button" className="user-button" aria-label={`Account menu for ${props.displayName}`} aria-expanded={profileOpen} onClick={toggleProfile}><span className="avatar"><UserRound size={16} /></span><span>{props.displayName}</span><span className="chevron">⌄</span></button>
          <div className="profile-popover" aria-hidden={!profileOpen} onMouseEnter={() => profileOpen && setProfileMenuEntered(true)}><span className="profile-hover-bridge" aria-hidden="true" /><strong>{props.displayName}</strong><Link className={`menu-button profile-link ${props.page === "profile" ? "current" : ""}`} aria-current={props.page === "profile" ? "page" : undefined} href="/profile/library">Profile</Link><button className="menu-button danger-text" onClick={signOut}>Sign out</button></div>
        </div>
      </div>
    </header>
  );
}
