import { Gauge, Trash2, UserRound } from "lucide-react";

import { shownName } from "@/lib/schemas/profile";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { getProfile } from "@/server/services/profile";
import { getUsage } from "@/server/services/usage";

import { SettingsCard } from "../settings-card";
import { DeleteAccountForm } from "./delete-account-form";
import { ProfileForm } from "./profile-form";
import { UsageList } from "./usage-list";

export const metadata = { title: "Account · Settings · Creator Board" };

/** Settings -> Account: your profile, what you use, and deleting the account. */
export default async function AccountSettingsPage() {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const [factors, profile, usage] = await Promise.all([
    supabase.auth.mfa.listFactors(),
    getProfile(supabase),
    getUsage(supabase, user.id),
  ]);
  const twoFactorOn = (factors.data?.totp.length ?? 0) > 0;
  const displayName = profile.ok ? profile.data.displayName : null;

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
      <div className="flex flex-col gap-6 lg:col-span-2">
        <SettingsCard icon={UserRound} title="Profile" description="Your name and photo, as shown in the app.">
          <ProfileForm
            displayName={displayName}
            email={user.email}
            avatarUrl={profile.ok ? profile.data.avatarUrl : null}
            shownName={shownName(displayName, user.email)}
          />
        </SettingsCard>

        <SettingsCard
          tone="danger"
          icon={Trash2}
          title="Danger zone"
          description="Irreversible actions that affect your account."
        >
          <div className="flex flex-col gap-1">
            <h3 className="text-sm font-medium">Delete account</h3>
            <p className="text-sm text-muted-foreground">
              Deletes your login and everything in Creator Board: boards, cards, attachments and history. This cannot
              be undone, so download your data first (Data tab) if you want to keep a copy.
            </p>
          </div>
          <DeleteAccountForm twoFactorOn={twoFactorOn} />
        </SettingsCard>
      </div>

      <SettingsCard icon={Gauge} title="Usage" description="What you use of each limit (archived items count too).">
        {usage.ok ? <UsageList usage={usage.data} /> : <p className="text-sm text-destructive">{usage.error}</p>}
      </SettingsCard>
    </div>
  );
}
