"use client";

import { Database, Monitor, ShieldCheck, User } from "lucide-react";
import { usePathname } from "next/navigation";

import { LinkTabs } from "@/components/ui/link-tabs";

const TABS = [
  { href: "/settings/account", label: "Account", icon: User },
  { href: "/settings/appearance", label: "Appearance", icon: Monitor },
  { href: "/settings/security", label: "Security", icon: ShieldCheck },
  { href: "/settings/data", label: "Data", icon: Database },
] as const;

export function SettingsTabs() {
  const pathname = usePathname();
  return <LinkTabs label="Settings" tabs={TABS.map((tab) => ({ ...tab, active: pathname === tab.href }))} />;
}
