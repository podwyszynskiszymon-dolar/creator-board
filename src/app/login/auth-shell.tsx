import type { ReactNode } from "react";

import { Logo } from "@/components/logo";
import { Petals } from "@/components/petals";

/**
 * The frame of every signed-out page (log in, forgot password, two-factor
 * code, new password, Claude's consent): a crimson side with the name, and the
 * form on the other side. On phones the crimson part is a band at the top.
 */
function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <main className="grid flex-1 grid-cols-1 grid-rows-[auto_1fr] lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:grid-rows-1">
      <div className="relative isolate flex overflow-hidden bg-primary p-5 text-primary-foreground md:p-10 lg:min-h-svh lg:flex-col lg:justify-end">
        <Petals />
        <div className="flex items-center gap-3 lg:flex-col lg:items-start lg:gap-5">
          <Logo className="size-10 lg:size-16" />
          <p className="text-xl font-bold tracking-[-0.04em] lg:text-5xl">kanbanOS</p>
        </div>
      </div>
      <div className="flex flex-col items-center px-4 py-10 md:px-10 lg:justify-center">
        <div className="flex w-full max-w-md flex-col gap-8">{children}</div>
      </div>
    </main>
  );
}

/** A signed-out page with a big title above its form. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <AuthFrame>
      <div className="flex flex-col gap-3">
        <h1 className="text-3xl leading-tight font-bold tracking-[-0.035em] text-balance md:text-4xl">{title}</h1>
        {subtitle && <p className="text-muted-foreground">{subtitle}</p>}
      </div>
      {children}
    </AuthFrame>
  );
}
