"use client";

import { Menu as BaseMenu } from "@base-ui/react/menu";
import type { ComponentProps } from "react";
import { cn, DropdownMenu } from "szym-ui";

/**
 * The app's dropdown menu: szym-ui's DropdownMenu with our sizes. Screens use
 * it as `import * as Menu from "@/components/ui/menu"`, then <Menu.Root>,
 * <Menu.Trigger>, <Menu.Content> and <Menu.Item>.
 * Arrow keys, Escape, focus and screen reader support come from Base UI, which
 * the kit is built on.
 */

export const { Root, Trigger, Group, GroupLabel, RadioGroup, Separator, Sub } = DropdownMenu;

type WithClass<T> = Omit<T, "className"> & { className?: string };

/** 40px on phones (a comfortable tap), 36px from tablets up. */
const ROW = "min-h-10 cursor-pointer md:min-h-9";

export function Content({ className, ...props }: WithClass<ComponentProps<typeof DropdownMenu.Content>>) {
  return (
    <DropdownMenu.Content
      {...props}
      className={cn(
        // The kit slides a highlight behind the current row. A colour dot has its own ring, so hide it there.
        "has-[[data-swatch][data-highlighted]]:[&>[aria-hidden]:first-child]:invisible",
        className,
      )}
    />
  );
}

export function SubContent({ className, ...props }: WithClass<ComponentProps<typeof DropdownMenu.SubContent>>) {
  return <DropdownMenu.SubContent {...props} className={cn(className)} />;
}

export function Item({ className, ...props }: WithClass<ComponentProps<typeof DropdownMenu.Item>>) {
  return <DropdownMenu.Item {...props} className={cn(ROW, className)} />;
}

export function CheckboxItem({ className, ...props }: WithClass<ComponentProps<typeof DropdownMenu.CheckboxItem>>) {
  return <DropdownMenu.CheckboxItem {...props} className={cn(ROW, className)} />;
}

export function SubTrigger({ className, ...props }: WithClass<ComponentProps<typeof DropdownMenu.SubTrigger>>) {
  return <DropdownMenu.SubTrigger {...props} className={cn(ROW, className)} />;
}

/** One round colour in a menu's colour grid (inside RadioGroup). The kit has text rows only, so this is ours. */
export function SwatchItem({ className, ...props }: WithClass<ComponentProps<typeof BaseMenu.RadioItem>>) {
  return (
    <BaseMenu.RadioItem
      {...props}
      data-swatch=""
      closeOnClick
      className={cn(
        "flex size-6 cursor-pointer items-center justify-center rounded-item outline-none data-highlighted:ring-2 data-highlighted:ring-ring",
        className,
      )}
    />
  );
}

export const SwatchIndicator = BaseMenu.RadioItemIndicator;
