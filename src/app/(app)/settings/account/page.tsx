import { Trash2 } from "lucide-react";

import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";

import { DeleteAccountForm } from "./delete-account-form";
import { SettingsCard } from "../settings-card";

export const metadata = { title: "Account · Settings · Creator Board" };

/** Settings -> Account: your profile, what you use, and deleting the account. */
export default async function AccountSettingsPage() {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const twoFactorOn = (factors?.totp.length ?? 0) > 0;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <div className="flex flex-col gap-6 lg:col-span-2">
        <SettingsCard
          tone="danger"
          icon={Trash2}
          title="Danger zone"
          description="Irreversible actions that affect your account."
        >
          <div className="flex flex-col gap-1">
            <h3 className="text-sm font-medium">Delete account</h3>
            <p className="text-sm text-muted-foreground">
              Deletes your login and everything in Creator Board: boards, cards, photos and history. This cannot be
              undone, so download your data first (Data tab) if you want to keep a copy.
            </p>
          </div>
          <DeleteAccountForm twoFactorOn={twoFactorOn} />
        </SettingsCard>
      </div>
    </div>
  );
}
