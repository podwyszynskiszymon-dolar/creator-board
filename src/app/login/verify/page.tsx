import { redirect } from "next/navigation";

import { safeNextPath } from "@/lib/safe-redirect";
import { getAuthStatus } from "@/server/auth";

import { VerifyForm } from "./verify-form";
import { AuthLogo } from "../auth-shell";

export const metadata = { title: "Two-factor code · Creator Board" };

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
