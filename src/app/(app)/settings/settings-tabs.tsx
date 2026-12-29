"use client";

import { Database, Monitor, ShieldCheck, User } from "lucide-react";
import { usePathname } from "next/navigation";

import { LinkTabs } from "@/components/ui/link-tabs";
import { useI18n } from "@/i18n/client";

const TABS = [
  { href: "/settings/account", key: "account", icon: User },
  { href: "/settings/appearance", key: "appearance", icon: Monitor },
  { href: "/settings/security", key: "security", icon: ShieldCheck },
  { href: "/settings/data", key: "data", icon: Database },
] as const;

export function SettingsTabs() {
  const pathname = usePathname();
  const { t } = useI18n();
  return (
    <LinkTabs
      side
      label={t.settings.title}
      tabs={TABS.map(({ href, key, icon }) => ({ href, icon, label: t.settings.tabs[key], active: pathname === href }))}
    />
  );
}
