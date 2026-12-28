"use client";

import { Menu } from "@base-ui/react/menu";
import { Check, ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";

import { cn } from "@/lib/utils";
import { POPUP } from "@/components/ui/menu-styles";

/**
 * A dropdown button whose choices are links (for example a date range kept
 * in the URL). The chosen one shows a tick; picking one navigates there.
 */
export function LinkMenu({
  label,
  icon,
  options,
  className,
}: {
  /** What the button is for, read by screen readers before the current choice. */
  label: string;
  /** An already-drawn icon element (a component cannot be passed from a server page). */
  icon?: ReactNode;
  options: { href: string; label: string; active: boolean }[];
  className?: string;
}) {
  const router = useRouter();
  const current = options.find((option) => option.active) ?? options[0];
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={`${label}: ${current?.label ?? ""}`}
        className={cn(
          "flex h-10 max-w-full min-w-0 items-center gap-2 rounded-full bg-card dark:border px-3 text-sm font-medium shadow-panel hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring aria-expanded:bg-muted",
          className,
        )}
      >
        {icon}
        <span className="truncate">{current?.label}</span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={6} align="end" className="z-50 outline-none">
          <Menu.Popup className={cn(POPUP, "min-w-48")}>
            {options.map((option) => (
              <Menu.Item
                key={option.href}
                className="flex min-h-10 items-center gap-2 rounded-xl px-2 text-sm outline-none data-highlighted:bg-muted"
                onClick={() => router.push(option.href)}
              >
                <Check className={cn("size-4", !option.active && "invisible")} aria-hidden="true" />
                {option.label}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
