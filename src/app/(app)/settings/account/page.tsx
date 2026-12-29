import { Gauge, Trash2, UserRound } from "lucide-react";

import { getI18n } from "@/i18n/server";
import { shownName } from "@/lib/schemas/profile";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { getProfile } from "@/server/services/profile";
import { getUsage } from "@/server/services/usage";

import { SettingsCard } from "../settings-card";
import { DeleteAccountForm } from "./delete-account-form";
import { ProfileForm } from "./profile-form";
import { UsageList } from "./usage-list";

/** The browser tab title, in the app's language. */
export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: `${t.titles.account} · ${t.titles.settings} · kanbanOS` };
}

/** Settings -> Account: your profile, what you use, and deleting the account. */
export default async function AccountSettingsPage() {
  const user = await requireUser();
  const { t } = await getI18n();
  const supabase = await createSupabaseServerClient();
  const [factors, profile, usage] = await Promise.all([
    supabase.auth.mfa.listFactors(),
    getProfile(supabase, user.id),
    getUsage(supabase, user.id),
  ]);
  const twoFactorOn = (factors.data?.totp.length ?? 0) > 0;
  const displayName = profile.ok ? profile.data.displayName : null;

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
      <div className="flex flex-col gap-6 lg:col-span-2">
        <SettingsCard icon={UserRound} title={t.settings.profile} description={t.settings.profileText}>
          <ProfileForm
            displayName={displayName}
            email={user.email}
            avatarUrl={profile.ok ? profile.data.avatarUrl : null}
            shownName={shownName(displayName, user.email)}
          />
        </SettingsCard>

        <SettingsCard tone="danger" icon={Trash2} title={t.settings.dangerZone} description={t.settings.dangerText}>
          <div className="flex flex-col gap-1">
            <h3 className="text-sm font-medium">{t.settings.deleteAccount}</h3>
            <p className="text-sm text-muted-foreground">{t.settings.deleteAccountText}</p>
          </div>
          <DeleteAccountForm twoFactorOn={twoFactorOn} />
        </SettingsCard>
      </div>

      <SettingsCard icon={Gauge} title={t.settings.usage} description={t.settings.usageText}>
        {usage.ok ? <UsageList usage={usage.data} /> : <p className="text-sm text-destructive">{usage.error}</p>}
      </SettingsCard>
    </div>
  );
}
