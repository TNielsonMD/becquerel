"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { ProfileLibrary, type SavedArticleRow, type SavedTopicRow } from "@/components/ProfileLibrary";
import { ProfileSettings } from "@/components/ProfileSettings";
import type { UserPreferences } from "@/lib/auth/authorized-user";

type Props = {
  displayName: string;
  email: string;
  authenticationMethod: string | null;
  initialPreferences: UserPreferences;
  topics: SavedTopicRow[];
  articles: SavedArticleRow[];
  loadError: boolean;
};

export function ProfileWorkspace(props: Props) {
  const pathname = usePathname();
  const [preferences, setPreferences] = useState(props.initialPreferences);
  const settingsActive = pathname === "/profile/settings";

  return <>
    <div hidden={settingsActive}>
      <ProfileLibrary displayName={props.displayName} preferences={preferences} topics={props.topics} articles={props.articles} loadError={props.loadError} />
    </div>
    <div hidden={!settingsActive}>
      <ProfileSettings displayName={props.displayName} email={props.email} authenticationMethod={props.authenticationMethod} initialPreferences={preferences} onPreferencesChange={setPreferences} />
    </div>
  </>;
}
