import type { ComponentProps } from "react";
import { cn, Input as KitInput } from "szym-ui";

/** The app's text field: szym-ui's Input on our soft field colour, so it shows on white cards and on the page. */
export function Input({ className, ...props }: ComponentProps<"input">) {
  return <KitInput {...props} className={cn("bg-muted px-3.5", className)} />;
}
