import type { ReactNode } from "react";

/**
 * The frame of every signed-out page (log in, forgot password, two-factor
 * code, new password, Claude's consent): the logo, a big title, a subtitle
 * and the white card with the form.
 */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 px-4 py-10">
      <AuthLogo />
      <div className="flex flex-col items-center gap-1 text-center">
        <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">{title}</h1>
        {subtitle && <p className="text-muted-foreground md:text-lg">{subtitle}</p>}
      </div>
      <div className="w-full max-w-md rounded-2xl border bg-card p-6 shadow-panel md:p-8">{children}</div>
    </main>
  );
}

/** The logo and name above every signed-out page. */
export function AuthLogo() {
  return (
    <div className="flex items-center gap-3 text-2xl font-semibold tracking-tight">
      <span aria-hidden="true" className="flex size-11 items-center justify-center rounded-xl bg-foreground text-background">
        <span className="size-5 rounded-md border-2 border-current" />
      </span>
      Creator Board
    </div>
  );
}
