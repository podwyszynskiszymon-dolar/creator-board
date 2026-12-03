import { KeyRound, Smartphone } from "lucide-react";

import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";

import { SettingsCard } from "../settings-card";
import { ChangePasswordForm } from "./change-password-form";
import { TwoFactorSection } from "./two-factor-section";
import { getI18n } from "@/i18n/server";

/** The browser tab title, in the app's language. */
export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: `${t.titles.security} · ${t.titles.settings} · kanbanOS` };
}

export default async function SecuritySettingsPage() {
  await requireUser();
  const { t } = await getI18n();

  const supabase = await createSupabaseServerClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  // Only confirmed ("verified") authenticator apps count as switched on.
  const twoFactorOn = (factors?.totp.length ?? 0) > 0;

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
      <SettingsCard icon={KeyRound} title={t.settings.changePassword} description={t.settings.changePasswordText}>
        <ChangePasswordForm />
      </SettingsCard>
      <SettingsCard
        icon={Smartphone}
        title={t.settings.twoFactor}
        description={t.settings.twoFactorText}
        action={
          <span
            className={
              twoFactorOn
                ? "rounded-full bg-pal-green-soft px-2 py-0.5 text-xs font-medium text-pal-green-text"
                : "rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground"
            }
          >
            {twoFactorOn ? t.settings.on : t.settings.off}
          </span>
        }
      >
        <TwoFactorSection enabled={twoFactorOn} />
      </SettingsCard>
    </div>
  );
}
