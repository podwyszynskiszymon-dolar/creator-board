import { ForgotForm } from "./forgot-form";
import { AuthLogo } from "../auth-shell";

export const metadata = { title: "Forgot password · Creator Board" };

export default function ForgotPasswordPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 px-4 py-10">
      <AuthLogo />
      <ForgotForm />
    </main>
  );
}
