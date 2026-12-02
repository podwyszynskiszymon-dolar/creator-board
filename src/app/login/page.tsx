import { redirect } from "next/navigation";

import { safeNextPath } from "@/lib/safe-redirect";
import { getAuthStatus } from "@/server/auth";

import { AuthShell } from "./auth-shell";
import { LoginForm } from "./login-form";
import { getI18n } from "@/i18n/server";

/** The browser tab title, in the app's language. */
export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: `${t.titles.login} · kanbanOS` };
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const status = await getAuthStatus();
  if (status === "signed-in") redirect("/");
  if (status === "needs-second-factor") redirect("/login/verify");

  const { next, error, deleted } = await searchParams;
  const { t } = await getI18n();
  // Only known codes are shown; the URL can never inject its own text.
  const notice = error === "link" ? t.auth.linkProblem : undefined;
  const info = deleted === "1" ? t.auth.accountDeleted : undefined;

  return (
    <AuthShell title={t.auth.logInTitle} subtitle={t.auth.logInSubtitle}>
      <LoginForm next={safeNextPath(next)} notice={notice} info={info} />
    </AuthShell>
  );
}
