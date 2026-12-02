import { HardDrive, Inbox, LayoutGrid, SquareStack } from "lucide-react";

import { getI18n } from "@/i18n/server";
import { formatBytes } from "@/lib/format-bytes";
import { cn } from "@/lib/utils";
import { LIMITS, type Usage } from "@/server/services/usage";

/** One line per limit: what it is, "used / limit", and a bar (an SVG: inline styles are blocked by the CSP). */
export async function UsageList({ usage }: { usage: Usage }) {
  const { t } = await getI18n();
  const rows = [
    { icon: LayoutGrid, label: t.settings.usageBoards, used: usage.boards, limit: LIMITS.boards, text: `${usage.boards} / ${LIMITS.boards}` },
    { icon: Inbox, label: t.settings.usageInbox, used: usage.inbox, limit: LIMITS.inbox, text: `${usage.inbox} / ${LIMITS.inbox}` },
    {
      icon: SquareStack,
      label: usage.biggestBoard ? t.settings.usageCards(usage.biggestBoard.name) : t.settings.usageCardsPerBoard,
      used: usage.biggestBoard?.cards ?? 0,
      limit: LIMITS.cardsPerBoard,
      text: `${usage.biggestBoard?.cards ?? 0} / ${LIMITS.cardsPerBoard}`,
    },
    {
      icon: HardDrive,
      label: t.settings.usageStorage,
      used: usage.storageBytes,
      limit: LIMITS.storageBytes,
      text: `${formatBytes(usage.storageBytes)} / ${formatBytes(LIMITS.storageBytes)}`,
    },
  ];

  return (
    <ul className="flex flex-col gap-4">
      {rows.map((row) => {
        const share = Math.min(row.used / row.limit, 1);
        return (
          <li key={row.label} className="flex flex-col gap-2">
            <span className="flex items-center gap-2 text-sm">
              <row.icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate font-medium">{row.label}</span>
              <span className="text-muted-foreground tabular-nums">{row.text}</span>
            </span>
            <svg
              role="img"
              aria-label={`${row.label}: ${row.text}`}
              viewBox="0 0 100 6"
              preserveAspectRatio="none"
              className="h-1.5 w-full overflow-hidden rounded-full"
            >
              <rect width="100" height="6" className="fill-muted" />
              {/* At least a sliver, so "some used" never looks like "none". */}
              {row.used > 0 && (
                <rect
                  width={Math.max(share * 100, 2)}
                  height="6"
                  className={cn(share >= 0.9 ? "fill-destructive" : "fill-primary")}
                />
              )}
            </svg>
          </li>
        );
      })}
    </ul>
  );
}
