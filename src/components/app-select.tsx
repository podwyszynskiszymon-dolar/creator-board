"use client";

import { Select } from "@base-ui/react/select";
import { Check, ChevronsUpDown } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * A styled dropdown (Base UI Select) used instead of the browser's native
 * <select>. The native list is drawn by the operating system (its own font,
 * no dark mode); this one uses our font and theme, and keeps full keyboard
 * and screen reader support (arrow keys, type to search, Enter, Escape).
 */

export type SelectOption = {
  value: string;
  label: string;
  /** Optional Tailwind classes for a small colored dot before the label. */
  dot?: string | undefined;
};

type AppSelectProps = {
  options: SelectOption[];
  defaultValue: string;
  onValueChange: (value: string) => void;
  /** Connects to a <label htmlFor>. */
  id?: string;
  /** Used when there is no visible label. */
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
};

export function AppSelect({ options, defaultValue, onValueChange, id, ariaLabel, disabled, className }: AppSelectProps) {
  const items = options.map(({ value, label }) => ({ value, label }));
  const byValue = new Map(options.map((option) => [option.value, option]));

  return (
    <Select.Root
      items={items}
      defaultValue={defaultValue}
      disabled={disabled}
      onValueChange={(value) => {
        if (typeof value === "string") onValueChange(value);
      }}
    >
      <Select.Trigger
        id={id}
        aria-label={ariaLabel}
        className={cn(
          "flex h-10 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-input bg-background px-3 text-left text-sm outline-none transition-colors select-none hover:bg-muted/60 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 data-disabled:opacity-50 data-popup-open:border-ring md:h-9",
          className,
        )}
      >
        <Select.Value className="flex min-w-0 items-center gap-2 truncate">
          {(value: string | null) => {
            const option = value ? byValue.get(value) : undefined;
            return (
              <>
                {option?.dot && <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", option.dot)} />}
                <span className="truncate">{option?.label ?? "Choose…"}</span>
              </>
            );
          }}
        </Select.Value>
        <Select.Icon className="text-muted-foreground">
          <ChevronsUpDown className="size-4" aria-hidden="true" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner sideOffset={6} alignItemWithTrigger={false} className="z-50 outline-none select-none">
          <Select.Popup className="max-h-[var(--available-height)] min-w-[var(--anchor-width)] origin-[var(--transform-origin)] overflow-y-auto rounded-xl border bg-popover p-1 text-sm text-popover-foreground shadow-xl outline-none transition-[scale,opacity] duration-100 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
            <Select.List>
              {options.map((option) => (
                <Select.Item
                  key={option.value}
                  value={option.value}
                  className="grid cursor-pointer grid-cols-[1rem_1fr] items-center gap-2 rounded-lg py-2 pr-3 pl-2 outline-none select-none data-highlighted:bg-muted data-selected:font-medium"
                >
                  <Select.ItemIndicator className="col-start-1 text-primary">
                    <Check className="size-4" aria-hidden="true" />
                  </Select.ItemIndicator>
                  <Select.ItemText className="col-start-2 flex items-center gap-2">
                    {option.dot && <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", option.dot)} />}
                    {option.label}
                  </Select.ItemText>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
