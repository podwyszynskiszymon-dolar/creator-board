import { Download, FileJson } from "lucide-react";

import { requireUser } from "@/server/auth";

import { SettingsCard } from "../settings-card";

export const metadata = { title: "Data · Settings · Creator Board" };

/** Settings -> Data: download everything (deleting the account is on the Account tab). */
export default async function DataSettingsPage() {
  await requireUser();

  return (
    <SettingsCard
      icon={FileJson}
      title="Download your data"
      description="One JSON file with everything stored about you."
      className="max-w-3xl"
    >
      <p className="text-sm text-muted-foreground">
        Your boards (archived ones too) with their columns, tags and cards, your inbox, checklists and links, a list of
        your photos (names and sizes; the images stay in the app) and the last 30 days of history.
      </p>
      {/* A plain link (not a client-side navigation): the browser downloads the file. */}
      <a
        href="/settings/data/export"
        download
        className="inline-flex h-10 items-center gap-2 self-start rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <Download className="size-4" aria-hidden="true" /> Download my data
      </a>
    </SettingsCard>
  );
}
