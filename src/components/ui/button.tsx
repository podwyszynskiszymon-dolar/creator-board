import type { ComponentProps } from "react";
import { buttonVariants, cn, Button as KitButton } from "szym-ui";

/**
 * The app's button: szym-ui's Button with our sizes. Screens import it from
 * here, never from the kit, so the look can change in one place.
 */
const VARIANT = {
  default: "primary",
  secondary: "secondary",
  outline: "outline",
  ghost: "ghost",
  destructive: "destructive",
  link: "link",
} as const;

const SIZE = { default: "md", sm: "sm", icon: "icon" } as const;

// Icons are 16px unless they set their own size. "disabled:" is for plain
// elements styled with buttonClass(); the kit itself looks at data-disabled.
const BASE =
  "[&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 disabled:pointer-events-none disabled:opacity-50";

const VARIANT_CLASS: Partial<Record<keyof typeof VARIANT, string>> = {
  // White, so they stand out from the stone page.
  outline: "bg-card aria-expanded:bg-muted",
  destructive: "bg-card",
};

const SIZE_CLASS: Record<keyof typeof SIZE, string> = {
  default: "px-4 text-sm",
  // Small on computers only: phones and tablets in portrait need a 40px target.
  sm: "gap-1.5 px-3 text-[0.8rem] md:h-8 [&_svg:not([class*='size-'])]:size-3.5",
  icon: "",
};

type ButtonLook = { variant?: keyof typeof VARIANT; size?: keyof typeof SIZE };

function appClasses({ variant = "default", size = "default" }: ButtonLook) {
  return cn(BASE, VARIANT_CLASS[variant], SIZE_CLASS[size]);
}

/** The button look for something that is not a <Button>: a link, or a menu's trigger. */
export function buttonClass({ className, variant = "default", size = "default" }: ButtonLook & { className?: string }) {
  return cn(
    buttonVariants({ variant: VARIANT[variant], size: SIZE[size] }),
    appClasses({ variant, size }),
    className,
  );
}

export type ButtonProps = Omit<ComponentProps<typeof KitButton>, "variant" | "size" | "className"> &
  ButtonLook & { className?: string };

export function Button({ className, variant = "default", size = "default", ...props }: ButtonProps) {
  return (
    <KitButton
      {...props}
      variant={VARIANT[variant]}
      size={SIZE[size]}
      className={cn(appClasses({ variant, size }), className)}
    />
  );
}
