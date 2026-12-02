"use client";

import { Clock } from "lucide-react";
import { useId, useState } from "react";

import { useI18n } from "@/i18n/client";
import { formatEstimate, parseEstimate } from "@/lib/estimate";
import { cn } from "@/lib/utils";

import { DATE_INPUT } from "./card-panel";

/**
 * Time estimate typed as "1h 30m". Read when the field is left (or Enter is
 * pressed); a value it cannot read shows a message under the field and is not
 * saved. `onChange` gets minutes, or null when the field is emptied.
 */
export function EstimateInput({
  id,
  name,
  minutes,
  onChange,
}: {
  id: string;
  /** Set inside a form, so the form can read the typed text on submit. */
  name?: string;
  /** The saved estimate (the field shows it as "1h 30m"). */
  minutes: number | null;
  onChange: (minutes: number | null) => void;
}) {
  const { t, msg } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();

  function commit(input: HTMLInputElement) {
    const result = parseEstimate(input.value);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    // Show it the tidy way ("90m" becomes "1h 30m").
    input.value = result.minutes === null ? "" : formatEstimate(result.minutes);
    if (result.minutes !== minutes) onChange(result.minutes);
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="relative">
        <Clock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input
          id={id}
          name={name}
          // key = saved value: the field resets after a refresh or an undo.
          key={`estimate:${minutes}`}
          type="text"
          inputMode="text"
          autoComplete="off"
          defaultValue={minutes === null ? "" : formatEstimate(minutes)}
          placeholder={t.card.estimatePlaceholder}
          maxLength={20}
          aria-invalid={error !== null}
          aria-describedby={error ? errorId : undefined}
          onBlur={(e) => commit(e.currentTarget)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit(e.currentTarget);
            }
          }}
          className={cn(DATE_INPUT, "pl-9", error && "border-destructive focus-visible:ring-destructive/30")}
        />
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-xs text-destructive">
          {msg(error)}
        </p>
      )}
    </div>
  );
}
