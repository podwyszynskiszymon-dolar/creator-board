"use client";

import { Check, ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";

import { cn } from "@/lib/utils";
import { buttonClass } from "@/components/ui/button";
import * as Menu from "@/components/ui/menu";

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
        className={buttonClass({ variant: "outline", className: cn("max-w-full min-w-0 shrink px-3", className) })}
      >
        {icon}
        <span className="truncate">{current?.label}</span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Content align="end">
        {options.map((option) => (
          <Menu.Item key={option.href} onClick={() => router.push(option.href)}>
            {option.label}
            {/* On the right, where the dropdown fields show theirs too. */}
            <Check className={cn("ml-auto size-4 text-caramel-text", !option.active && "invisible")} aria-hidden="true" />
          </Menu.Item>
        ))}
      </Menu.Content>
    </Menu.Root>
  );
}
