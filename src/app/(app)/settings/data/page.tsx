import { Download } from "lucide-react";

import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";

import { DeleteAccountForm } from "./delete-account-form";

export const metadata = { title: "Your data · Settings · Creator Board" };

/** Settings -> Your data: download everything, or delete the account. */
export default async function DataSettingsPage() {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const twoFactorOn = (factors?.totp.length ?? 0) > 0;

  return (
    <>
      <section className="flex flex-col gap-3" aria-labelledby="export-heading">
        <h2 id="export-heading" className="text-sm font-medium">
          Download your data
        </h2>
        <p className="text-sm text-muted-foreground">
          One JSON file with everything stored about you: your boards (archived ones too) with their columns, tags and
          cards, your inbox, checklists and links, a list of your photos (names and sizes; the images stay in the app)
          and the last 30 days of history.
        </p>
        {/* A plain link (not a client-side navigation): the browser downloads the file. */}
        <a
          href="/settings/data/export"
          download
          className="inline-flex h-10 items-center gap-2 self-start rounded-lg border border-input bg-background px-3 text-sm font-medium hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-ring md:h-9"
        >
          <Download className="size-4" aria-hidden="true" /> Download my data
        </a>
      </section>

      <section
        className="flex flex-col gap-3 rounded-xl border border-destructive/40 p-4"
        aria-labelledby="delete-heading"
      >
        <h2 id="delete-heading" className="text-sm font-medium text-destructive">
          Delete account
        </h2>
        <p className="text-sm text-muted-foreground">
          Deletes your login and everything in Creator Board: boards, cards, photos and history. This cannot be undone,
          so download your data first if you want to keep a copy.
        </p>
        <DeleteAccountForm twoFactorOn={twoFactorOn} />
      </section>
    </>
  );
}
