"use client";

import type { ComponentProps } from "react";
import { cn, Toggle as KitToggle } from "szym-ui";

type ToggleProps = Omit<ComponentProps<typeof KitToggle>, "className"> & { className?: string };

/**
 * An on/off button (szym-ui's Toggle) without the kit's own size and background:
 * each place here already has its look (a tag, a person, a filter).
 */
export function Toggle({ className, ...props }: ToggleProps) {
  return (
    <KitToggle
      {...props}
      className={cn("h-auto min-w-0 p-0 hover:bg-transparent data-pressed:bg-transparent", className)}
    />
  );
}
