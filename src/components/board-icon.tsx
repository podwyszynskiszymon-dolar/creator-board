import {
  BookOpen,
  Briefcase,
  Brush,
  Calendar,
  Camera,
  Clapperboard,
  Code,
  Film,
  Flag,
  Folder,
  Gamepad2,
  Guitar,
  Headphones,
  Heart,
  Image,
  LayoutGrid,
  Lightbulb,
  Map,
  Mic,
  Music,
  NotebookPen,
  Palette,
  PenTool,
  Piano,
  Rocket,
  Sparkles,
  Star,
  Swords,
  Target,
  Trophy,
  Video,
  Zap,
  type LucideIcon,
} from "lucide-react";

import type { BoardIcon as BoardIconName, PaletteColor } from "@/lib/schemas/boards";
import { cn } from "@/lib/utils";

/**
 * Only the 32 icons a board can use are imported (not the whole icon set),
 * which keeps the page small. The map must list every name in BOARD_ICONS;
 * TypeScript checks that.
 */
const ICONS: Record<BoardIconName, LucideIcon> = {
  "layout-grid": LayoutGrid,
  "gamepad-2": Gamepad2,
  swords: Swords,
  map: Map,
  trophy: Trophy,
  target: Target,
  rocket: Rocket,
  clapperboard: Clapperboard,
  film: Film,
  video: Video,
  camera: Camera,
  image: Image,
  music: Music,
  mic: Mic,
  headphones: Headphones,
  guitar: Guitar,
  piano: Piano,
  palette: Palette,
  brush: Brush,
  "pen-tool": PenTool,
  "notebook-pen": NotebookPen,
  "book-open": BookOpen,
  code: Code,
  lightbulb: Lightbulb,
  sparkles: Sparkles,
  zap: Zap,
  star: Star,
  heart: Heart,
  flag: Flag,
  calendar: Calendar,
  briefcase: Briefcase,
  folder: Folder,
};

/**
 * Tailwind only includes classes it can find written out in full, so each
 * color gets its literal class names here.
 */
const TEXT_COLOR: Record<PaletteColor, string> = {
  slate: "text-pal-slate-text",
  red: "text-pal-red-text",
  orange: "text-pal-orange-text",
  amber: "text-pal-amber-text",
  green: "text-pal-green-text",
  teal: "text-pal-teal-text",
  blue: "text-pal-blue-text",
  indigo: "text-pal-indigo-text",
  violet: "text-pal-violet-text",
  pink: "text-pal-pink-text",
};

export const DOT_COLOR: Record<PaletteColor, string> = {
  slate: "bg-pal-slate",
  red: "bg-pal-red",
  orange: "bg-pal-orange",
  amber: "bg-pal-amber",
  green: "bg-pal-green",
  teal: "bg-pal-teal",
  blue: "bg-pal-blue",
  indigo: "bg-pal-indigo",
  violet: "bg-pal-violet",
  pink: "bg-pal-pink",
};

function isIconName(name: string): name is BoardIconName {
  return Object.hasOwn(ICONS, name);
}

function isColor(color: string): color is PaletteColor {
  return Object.hasOwn(TEXT_COLOR, color);
}

/**
 * A board's icon in the board's color. Unknown values fall back to a grid icon in grey.
 */
export function BoardIcon({
  icon,
  color,
  className,
}: {
  icon: string;
  color: string;
  className?: string;
}) {
  const Icon = isIconName(icon) ? ICONS[icon] : LayoutGrid;
  const tint = isColor(color) ? TEXT_COLOR[color] : TEXT_COLOR.slate;
  return <Icon aria-hidden="true" className={cn("size-4 shrink-0", tint, className)} />;
}

/** The board's icon in white on a petal tile in the board's colour (navigation, board header, dashboard). */
export function BoardTile({ icon, color, className }: { icon: string; color: string; className?: string }) {
  return (
    <span
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-lg",
        isColor(color) ? DOT_COLOR[color] : DOT_COLOR.slate,
        className,
      )}
    >
      <BoardIcon icon={icon} color={color} className="size-1/2 text-white" />
    </span>
  );
}
