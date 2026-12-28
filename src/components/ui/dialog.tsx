"use client";

import type { ComponentProps } from "react";
import { cn, Dialog } from "szym-ui";

/**
 * The app's dialog: szym-ui's Dialog with our sizes. Use it as
 * `import * as Dialog from "@/components/ui/dialog"`. It keeps focus inside,
 * closes on Escape or a click outside, and gives focus back to its button.
 */
export const { Root, Trigger, Title, Description, Close } = Dialog;


type ContentProps = Omit<ComponentProps<typeof Dialog.Content>, "className" | "closeLabel"> & {
  className?: string;
  /** Read by screen readers on the X button, so it must be translated. */
  closeLabel: string;
};

export function Content({ className, ...props }: ContentProps) {
  return (
    <Dialog.Content
      {...props}
      className={cn(
        // Never wider than the screen, however long an email or a title inside is.
        "max-w-[min(30rem,calc(100vw-2rem))]",
        // The X is 40px on phones (a comfortable tap), the kit's 32px from tablets up.
        "max-md:[&>[data-dialog-close]]:top-2.5 max-md:[&>[data-dialog-close]]:right-2.5 max-md:[&>[data-dialog-close]]:size-10",
        className,
      )}
    />
  );
}
