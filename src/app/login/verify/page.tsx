import { redirect } from "next/navigation";

import { safeNextPath } from "@/lib/safe-redirect";
import { getAuthStatus } from "@/server/auth";

import { VerifyForm } from "./verify-form";

export const metadata = { title: "Two-factor code · Creator Board" };

export default async function VerifyPage({ searchParams }: PageProps<"/login/verify">) {
  const status = await getAuthStatus();
  if (status === "signed-out") redirect("/login");
  if (status === "signed-in") redirect("/");

  const { next } = await searchParams;

  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <VerifyForm next={safeNextPath(next)} />
    </main>
  );
}
