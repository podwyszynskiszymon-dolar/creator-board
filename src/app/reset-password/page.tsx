import { redirect } from "next/navigation";

import { getAuthStatus } from "@/server/auth";

import { NewPasswordForm } from "./new-password-form";

export const metadata = { title: "Choose a new password · Creator Board" };

export default async function ResetPasswordPage() {
  const status = await getAuthStatus();
  // Only reachable through the email link, which signs the user in first.
  if (status === "signed-out") redirect("/login?error=link");
  if (status === "needs-second-factor") redirect("/login/verify?next=/reset-password");

  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <NewPasswordForm />
    </main>
  );
}
