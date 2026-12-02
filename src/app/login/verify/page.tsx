import { redirect } from "next/navigation";

import { safeNextPath } from "@/lib/safe-redirect";
import { getAuthStatus } from "@/server/auth";

import { VerifyForm } from "./verify-form";
import { AuthLogo } from "../auth-shell";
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

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 px-4 py-10">
      <AuthLogo />
      <VerifyForm next={safeNextPath(next)} />
    </main>
  );
}
