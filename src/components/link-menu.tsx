"use client";

import { Menu } from "@base-ui/react/menu";
import { Check, ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";

import { cn } from "@/lib/utils";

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
          "flex h-10 items-center gap-2 rounded-xl border bg-card px-3 text-sm font-medium shadow-xs hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring aria-expanded:bg-muted",
          className,
        )}
      >
        {icon}
        {current?.label}
        <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={6} align="end" className="z-50 outline-none">
          <Menu.Popup className="min-w-48 rounded-xl border bg-popover p-1 text-popover-foreground shadow-lg outline-none">
            {options.map((option) => (
              <Menu.Item
                key={option.href}
                className="flex min-h-10 items-center gap-2 rounded-md px-2 text-sm outline-none data-highlighted:bg-muted"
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
