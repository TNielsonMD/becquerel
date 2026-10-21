"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { ProfileLibrary } from "@/components/ProfileLibrary";
import { ProfileSettings } from "@/components/ProfileSettings";
import type { UserPreferences } from "@/lib/auth/authorized-user";

type Props = {
  displayName: string;
  email: string;
  authenticationMethod: string | null;
  initialPreferences: UserPreferences;
  userId: string;
};

export function ProfileWorkspace(props: Props) {
  const pathname = usePathname();
  const [preferences, setPreferences] = useState(props.initialPreferences);
  const settingsActive = pathname === "/profile/settings";

  return <>
    <div hidden={settingsActive}>
      <ProfileLibrary displayName={props.displayName} preferences={preferences} userId={props.userId} enabled={!settingsActive} />
    </div>
    <div hidden={!settingsActive}>
      <ProfileSettings displayName={props.displayName} email={props.email} authenticationMethod={props.authenticationMethod} initialPreferences={preferences} onPreferencesChange={setPreferences} />
    </div>
  </>;
}
