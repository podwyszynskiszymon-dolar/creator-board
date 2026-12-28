import type { ComponentProps } from "react";
import { cn, Textarea as KitTextarea } from "szym-ui";

/** The app's multi-line text field: szym-ui's Textarea (it grows with the text) on our soft field colour. */
export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <KitTextarea {...props} className={cn("bg-muted px-3.5", className)} />;
}
