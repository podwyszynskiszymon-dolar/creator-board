import { ForgotForm } from "./forgot-form";
import { AuthShell } from "../auth-shell";
import { getI18n } from "@/i18n/server";

/** The browser tab title, in the app's language. */
export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: `${t.titles.forgotPassword} · kanbanOS` };
}

export default async function ForgotPasswordPage() {
  const { t } = await getI18n();
  return (
    <AuthShell title={t.auth.forgotTitle} subtitle={t.auth.forgotText}>
      <ForgotForm />
    </AuthShell>
  );
}
