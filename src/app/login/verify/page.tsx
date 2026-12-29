import { redirect } from "next/navigation";

import { safeNextPath } from "@/lib/safe-redirect";
import { getAuthStatus } from "@/server/auth";

import { VerifyForm } from "./verify-form";
import { AuthShell } from "../auth-shell";
import { getI18n } from "@/i18n/server";

/** The browser tab title, in the app's language. */
export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: `${t.titles.twoFactor} · kanbanOS` };
}

export default async function VerifyPage({ searchParams }: PageProps<"/login/verify">) {
  const status = await getAuthStatus();
  if (status === "signed-out") redirect("/login");
  if (status === "signed-in") redirect("/");

  const { next } = await searchParams;

  const { t } = await getI18n();
  return (
    <AuthShell title={t.auth.verifyTitle} subtitle={t.auth.verifyText}>
      <VerifyForm next={safeNextPath(next)} />
    </AuthShell>
  );
}
