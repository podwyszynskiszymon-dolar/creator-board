import { AlertTriangle, Inbox } from "lucide-react";
import Link from "next/link";

import { getI18n } from "@/i18n/server";
import type { BlockedCard } from "@/server/services/cards";

import { Panel, PanelEmpty } from "./panel";

/**
 * Cards marked as blocked, across all boards and the inbox, with the reason
 * (plain text, cut to two lines). There is no "All" link: the board filter
 * for blocked cards works one board at a time.
 */
export async function BlockedPanel({ cards, total, className }: { cards: BlockedCard[]; total: number; className?: string }) {
  const { t } = await getI18n();
  const more = total - cards.length;
  return (
    <Panel title={t.dashboard.blocked} icon={AlertTriangle} className={className}>
      {cards.length === 0 ? (
        <PanelEmpty>{t.dashboard.nothingBlocked}</PanelEmpty>
      ) : (
        <div className="flex flex-col gap-1.5">
          <ul className="flex flex-col divide-y rounded-xl border">
            {cards.map((card) => (
              <li key={card.id}>
                <Link
                  href={card.board ? `/boards/${card.board.id}?card=${card.id}` : `/inbox?card=${card.id}`}
                  className="flex min-h-12 flex-col gap-0.5 px-3 py-2 hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                >
                  <span className="truncate text-sm font-medium">{card.title}</span>
                  <span className="line-clamp-2 text-xs break-words text-pal-red-text">{card.reason}</span>
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    {card.board ? (
                      <span className="truncate">{card.board.name}</span>
                    ) : (
                      <>
                        <Inbox className="size-3" aria-hidden="true" /> {t.common.inbox}
                      </>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {more > 0 && <p className="text-xs text-muted-foreground">{t.dashboard.andMoreBlocked(more)}</p>}
        </div>
      )}
    </Panel>
  );
}
