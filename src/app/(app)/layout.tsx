import Link from "next/link";

import { Button } from "@/components/ui/button";
import { requireUser } from "@/server/auth";

import { logout } from "./actions";

/**
 * Wraps every page of the app (the "(app)" folder is a route group: it adds
 * no part to the URL). requireUser() runs before anything renders, so signed
 * out visitors never see these pages.
 */
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="flex items-center justify-between border-b px-6 py-3">
        <Link href="/" className="font-semibold">
          Creator Board
        </Link>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-muted-foreground">Signed in as {user.email}</span>
          <Link href="/settings/security" className="underline-offset-4 hover:underline">
            Security
          </Link>
          <form action={logout}>
            <Button type="submit" variant="outline" size="sm">
              Log out
            </Button>
          </form>
        </div>
      </header>
      {children}
    </div>
  );
}
