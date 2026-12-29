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
      {/* From 1280px the sections stand in a menu on the left. */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[13rem_minmax(0,1fr)] xl:gap-10">
        <SettingsTabs />
        <div className="flex flex-col gap-6">{children}</div>
      </div>
      <VersionLabel {...appVersion()} className="justify-center pt-2" />
    </main>
  );
}
