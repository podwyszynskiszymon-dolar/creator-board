import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";

import { ChangePasswordForm } from "./change-password-form";
import { TwoFactorSection } from "./two-factor-section";

export const metadata = { title: "Security · Creator Board" };

export default async function SecuritySettingsPage() {
  await requireUser();

  const supabase = await createSupabaseServerClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  // Only confirmed ("verified") authenticator apps count as switched on.
  const twoFactorOn = (factors?.totp.length ?? 0) > 0;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Change password</CardTitle>
          <CardDescription>At least 12 characters.</CardDescription>
        </CardHeader>
        <CardContent>
          <ChangePasswordForm />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Two-factor login</CardTitle>
          <CardDescription>Optional. A code from your phone in addition to your password.</CardDescription>
        </CardHeader>
        <CardContent>
          <TwoFactorSection enabled={twoFactorOn} />
        </CardContent>
      </Card>
    </>
  );
}
