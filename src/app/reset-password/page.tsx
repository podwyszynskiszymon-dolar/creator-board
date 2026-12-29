import { redirect } from "next/navigation";

import { getAuthStatus } from "@/server/auth";

import { NewPasswordForm } from "./new-password-form";
import { AuthShell } from "../login/auth-shell";
import { getI18n } from "@/i18n/server";

/** The browser tab title, in the app's language. */
export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: `${t.titles.newPassword} · kanbanOS` };
}

export default async function ResetPasswordPage() {
  const status = await getAuthStatus();
  // Only reachable through the email link, which signs the user in first.
  if (status === "signed-out") redirect("/login?error=link");
  if (status === "needs-second-factor") redirect("/login/verify?next=/reset-password");

  const { t } = await getI18n();
  return (
    <AuthShell title={t.auth.newPasswordTitle} subtitle={t.auth.newPasswordText}>
      <NewPasswordForm />
    </AuthShell>
  );
}
