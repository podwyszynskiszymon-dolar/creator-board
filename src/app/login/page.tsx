import { redirect } from "next/navigation";

import { safeNextPath } from "@/lib/safe-redirect";
import { getAuthStatus } from "@/server/auth";

import { AuthShell } from "./auth-shell";
import { LoginForm } from "./login-form";

export const metadata = { title: "Log in · Creator Board" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const status = await getAuthStatus();
  if (status === "signed-in") redirect("/");
  if (status === "needs-second-factor") redirect("/login/verify");

  const { next, error, deleted } = await searchParams;
  // Only known codes are shown; the URL can never inject its own text.
  const notice = error === "link" ? "That link is invalid or has expired. Request a new one." : undefined;
  const info = deleted === "1" ? "Your account and all its data were deleted." : undefined;

  return (
    <AuthShell title="Log in to your account" subtitle="Continue to Creator Board">
      <LoginForm next={safeNextPath(next)} notice={notice} info={info} />
    </AuthShell>
  );
}
