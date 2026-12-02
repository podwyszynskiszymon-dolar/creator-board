import { ForgotForm } from "./forgot-form";
import { AuthLogo } from "../auth-shell";
import { getI18n } from "@/i18n/server";

/** The browser tab title, in the app's language. */
export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: `${t.titles.forgotPassword} · kanbanOS` };
}

export default function ForgotPasswordPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 px-4 py-10">
      <AuthLogo />
      <ForgotForm />
    </main>
  );
}
