import { KeyRound, Smartphone } from "lucide-react";

import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";

import { SettingsCard } from "../settings-card";
import { ChangePasswordForm } from "./change-password-form";
import { TwoFactorSection } from "./two-factor-section";

export const metadata = { title: "Security · Settings · Creator Board" };

export default async function SecuritySettingsPage() {
  await requireUser();

  const supabase = await createSupabaseServerClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  // Only confirmed ("verified") authenticator apps count as switched on.
  const twoFactorOn = (factors?.totp.length ?? 0) > 0;

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
      <SettingsCard icon={KeyRound} title="Change password" description="At least 12 characters.">
        <ChangePasswordForm />
      </SettingsCard>
      <SettingsCard
        icon={Smartphone}
        title="Two-factor login"
        description="Optional. A code from your phone in addition to your password."
        action={
          <span
            className={
              twoFactorOn
                ? "rounded-md bg-green-500/15 px-2 py-0.5 text-xs font-medium text-green-700 dark:text-green-300"
                : "rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground"
            }
          >
            {twoFactorOn ? "On" : "Off"}
          </span>
        }
      >
        <TwoFactorSection enabled={twoFactorOn} />
      </SettingsCard>
    </div>
  );
}
