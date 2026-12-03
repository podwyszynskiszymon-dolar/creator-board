import {
  Archive,
  ArrowRightLeft,
  Columns3,
  Image as ImageIcon,
  LayoutGrid,
  Link2,
  ListChecks,
  MessageSquare,
  Pencil,
  Plus,
  SquarePen,
  Tag,
  Trash2,
  type LucideIcon,
} from "lucide-react";

import type { ChangeKind } from "@/lib/activity";
import { cn } from "@/lib/utils";

const KIND_ICON: Record<ChangeKind, LucideIcon> = {
  board: LayoutGrid,
  column: Columns3,
  tag: Tag,
  checklist: ListChecks,
  link: Link2,
  photo: ImageIcon,
  create: Plus,
  move: ArrowRightLeft,
  archive: Archive,
  rename: Pencil,
  edit: SquarePen,
  delete: Trash2,
  comment: MessageSquare,
};

/** A soft square with an icon for the kind of change (tag, checklist, move…). */
export function ChangeKindTile({ kind, className }: { kind: ChangeKind; className?: string }) {
  const Icon = KIND_ICON[kind];
  return (
    <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full border bg-card text-muted-foreground", className)}>
      <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
    </span>
  );
}
