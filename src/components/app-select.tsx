"use client";

import { cn, Select } from "szym-ui";

/**
 * A styled dropdown (szym-ui's Select) used instead of the browser's native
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
        // Same soft colour and height as the text and date fields next to it.
        className={cn("min-w-0 bg-muted px-3.5 md:h-9", className)}
      >
        <Select.Value className="flex min-w-0 items-center gap-2">
          {(value: string | null) => {
            const option = value ? byValue.get(value) : undefined;
            return (
              <>
                <Dot color={option?.dot} />
                <span className="truncate">{option?.label ?? "Choose…"}</span>
              </>
            );
          }}
        </Select.Value>
      </Select.Trigger>
      <Select.Content>
        {options.map((option) => (
          <Select.Item key={option.value} value={option.value} className="min-h-10 cursor-pointer md:min-h-9">
            <Dot color={option.dot} />
            {option.label}
          </Select.Item>
        ))}
      </Select.Content>
    </Select.Root>
  );
}
/** The small coloured circle before a label (nothing when the choice has no colour). */
function Dot({ color }: { color: string | undefined }) {
  if (!color) return null;
  return <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", color)} />;
}
