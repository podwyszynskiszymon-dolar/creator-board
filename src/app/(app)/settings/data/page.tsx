import { Download, FileJson } from "lucide-react";

import { requireUser } from "@/server/auth";

import { SettingsCard } from "../settings-card";
import { getI18n } from "@/i18n/server";

/** The browser tab title, in the app's language. */
export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: `${t.titles.data} · ${t.titles.settings} · kanbanOS` };
}

/** Settings -> Data: download everything (deleting the account is on the Account tab). */
export default async function DataSettingsPage() {
  const { t } = await getI18n();
  await requireUser();

  return (
    <SettingsCard
      icon={FileJson}
      title={t.settings.downloadTitle}
      description={t.settings.downloadText}
      className="max-w-3xl"
    >
      <p className="text-sm text-muted-foreground">{t.settings.downloadDetail}</p>
      {/* A plain link (not a client-side navigation): the browser downloads the file. */}
      <a
        href="/settings/data/export"
        download
        className="inline-flex h-10 items-center gap-2 self-start rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <Download className="size-4" aria-hidden="true" /> {t.settings.downloadButton}
      </a>
    </SettingsCard>
  );
}
