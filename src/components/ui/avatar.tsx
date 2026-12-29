import { cn } from "@/lib/utils";

const SIZE = {
  xs: "size-5 text-[0.625rem]",
  sm: "size-7 text-xs",
  md: "size-9 text-sm",
  lg: "size-12 text-base",
  xl: "size-24 text-3xl",
} as const;

/**
 * A leaf-shaped picture of a person, or the first letter of their name when there
 * is no photo. `src` is a short-lived signed link made on the server.
 */
export function Avatar({
  name,
  src,
  size = "md",
  className,
  decorative = false,
}: {
  name: string;
  src?: string | null;
  size?: keyof typeof SIZE;
  className?: string;
  /** True when the name is already written next to it (screen readers would hear it twice). */
  decorative?: boolean;
}) {
  const letter = name.trim().charAt(0).toUpperCase() || "?";
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-leaf bg-brand-soft font-bold text-brand-text ring-2 ring-card",
        SIZE[size],
        className,
      )}
      title={name}
      aria-hidden={decorative || undefined}
    >
      {src ? (
        // A plain <img>: the link is signed and short-lived, so Next's image cache would not help.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="size-full object-cover" />
      ) : (
        <span aria-hidden="true">{letter}</span>
      )}
      {!decorative && <span className="sr-only">{name}</span>}
    </span>
  );
}
