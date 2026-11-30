import { SettingsTabs } from "./settings-tabs";

export default function SettingsLayout({ children }: LayoutProps<"/settings">) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-6 p-4 md:p-6">
      <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
      <SettingsTabs />
      <div className="flex flex-col gap-6">{children}</div>
    </main>
  );
}
