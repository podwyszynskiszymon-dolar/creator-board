import { ForgotForm } from "./forgot-form";

export const metadata = { title: "Forgot password · Creator Board" };

export default function ForgotPasswordPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <ForgotForm />
    </main>
  );
}
