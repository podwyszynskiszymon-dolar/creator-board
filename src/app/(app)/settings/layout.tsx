import { Settings } from "lucide-react";

import { PageHeader } from "@/components/ui/page-header";
import { VersionLabel } from "@/components/version-label";
import { getI18n } from "@/i18n/server";
import { appVersion } from "@/server/version";

import { SettingsTabs } from "./settings-tabs";

export default async function SettingsLayout({ children }: LayoutProps<"/settings">) {
  const { t } = await getI18n();
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-4 md:p-8">
      <PageHeader icon={Settings} title={t.settings.title} subtitle={t.settings.subtitle} />
      <SettingsTabs />
      <div className="flex flex-col gap-6">{children}</div>
      <VersionLabel {...appVersion()} className="justify-center pt-2" />
    </main>
  );
}
