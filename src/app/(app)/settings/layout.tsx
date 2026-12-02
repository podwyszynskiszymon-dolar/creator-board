import { Settings } from "lucide-react";

import { PageHeader } from "@/components/ui/page-header";

import { SettingsTabs } from "./settings-tabs";

export default function SettingsLayout({ children }: LayoutProps<"/settings">) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-4 md:p-8">
      <PageHeader icon={Settings} title="Settings" subtitle="Manage your account, appearance and data." />
      <SettingsTabs />
      <div className="flex flex-col gap-6">{children}</div>
    </main>
  );
}
