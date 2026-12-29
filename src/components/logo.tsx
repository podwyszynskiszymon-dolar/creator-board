import { cn } from "@/lib/utils";

/**
 * The kanbanOS logo: a kabanos (a thin Polish dried sausage) on a warm cream
 * tile. Drawn as an SVG, so it stays sharp at every size and needs no image
 * file. The same drawing is the browser tab icon (src/app/icon.svg).
 * The tile keeps its own colours in dark mode, like an app icon.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={cn("size-9 shrink-0", className)}>
      {/* The tile has the app's petal corners: two round, two tight. */}
      <path d="M22 0H60a4 4 0 0 1 4 4V42a22 22 0 0 1-22 22H4a4 4 0 0 1-4-4V22A22 22 0 0 1 22 0Z" fill="#FBEEE4" />
      {/* Twine at both ends */}
      <path d="M10.5 48 5.5 53M10.5 48 4.5 49.5" stroke="#C99A6B" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <path d="M53.5 16 58.5 11M53.5 16 59.5 14.5" stroke="#C99A6B" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      {/* The sausage: one thick round-ended stroke with a gentle curve */}
      <path d="M14 45 C 24 33, 38 27, 50 19" stroke="#8C2B2B" strokeWidth="10" strokeLinecap="round" fill="none" />
      {/* Shine along the top */}
      <path d="M18.5 39.5 C 26 32, 36 27.5, 45.5 21.5" stroke="#C85A4E" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      {/* Flecks of fat */}
      <circle cx="24" cy="38.5" r="1.3" fill="#EDC2B0" />
      <circle cx="31.5" cy="33.8" r="1.1" fill="#EDC2B0" />
      <circle cx="38.5" cy="30" r="1.3" fill="#EDC2B0" />
      <circle cx="45" cy="25.6" r="1.1" fill="#EDC2B0" />
    </svg>
  );
}
