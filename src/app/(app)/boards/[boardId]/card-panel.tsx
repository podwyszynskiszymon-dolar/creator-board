"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Menu } from "@base-ui/react/menu";
import {
  AlertTriangle,
  Archive,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Copy,
  Clock,
  ExternalLink,
  Flag,
  Hash,
  History,
  Inbox,
  LayoutGrid,
  Link2,
  ListChecks,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Plus,
  Tag,
  Timer,
  Trash2,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useId, useState, useTransition, type FormEvent, type ReactNode } from "react";

import { AppSelect } from "@/components/app-select";
import { BoardIcon, DOT_COLOR } from "@/components/board-icon";
import { ExportItems, startDownload } from "@/components/export-menu";
import { TagChip } from "@/components/card-badges";
import { useToast } from "@/components/toast";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useQuickAction } from "@/components/use-quick-action";
import { useI18n } from "@/i18n/client";
import { INTL_LOCALE, type Locale } from "@/i18n/locales";
import { cardRef } from "@/lib/card-ref";
import { asPaletteColor } from "@/lib/palette-styles";
import { PRIORITIES, type Priority } from "@/lib/schemas/cards";
import { hrefWith } from "@/lib/url-params";
import { formatTracked, totalTracked } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { ActivityEntry } from "@/lib/activity";
import type { CardDetail } from "@/server/services/cards";
import { POPUP } from "@/components/ui/menu-styles";

import type { QuickActionResult } from "../actions";
import {
  addChecklistItemAction,
  addLinkAction,
  addTagToCardAction,
  archiveCardAction,
  deleteCardPermanentlyAction,
  deleteChecklistItemAction,
  deleteLinkAction,
  moveCardAction,
  moveCardToBoardAction,
  duplicateCardAction,
  removeTagFromCardAction,
  updateCardAction,
  updateChecklistItemAction,
} from "../../cards/actions";
import { setAssigneeAction } from "../sharing-actions";

import { useOpeningCard } from "./board-context";
import { CardActivity } from "./card-activity";
import { CardComments, type CommentPerson } from "./card-comments";
import { CardAttachments } from "./card-attachments";
import { CardTime, TimeTracked } from "./card-time";
import { EstimateInput } from "./estimate-input";
import type { TagInfo } from "./card-tile";

type ColumnOption = { id: string; name: string; color: string | null };
/** The board a card is on, for the breadcrumb (null for an inbox card). */
export type PanelBoard = {
  id: string;
  name: string;
  icon: string;
  color: string;
  key: string;
};

/** Select value meaning "the inbox" (not a real id, so it can never clash with one). */
const INBOX = "inbox";

const PRIORITY_DOT: Record<Priority, string> = {
  none: "bg-muted-foreground/40",
  low: "bg-pal-blue",
  medium: "bg-pal-amber",
  high: "bg-pal-red",
};

/** Priority choices for the dropdown (labels in the app's language), with a colored dot each. */
export function priorityOptions(labels: Record<Priority, string>) {
  return PRIORITIES.map((p) => ({ value: p, label: labels[p], dot: PRIORITY_DOT[p] }));
}

export const FIELD =
  "w-full rounded-xl border border-transparent bg-muted px-3.5 py-2 text-sm outline-none focus-visible:bg-card focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30";
const LABEL = "text-xs font-medium text-muted-foreground";

/**
 * The card title (card panel and new-card panel): a white field card like the
 * description, so it stands out from the stone panel background, with room
 * around the text and the hint. It grows with the text (field-sizing-content).
 * The text size is added where it is used.
 */
export const TITLE_FIELD =
  "field-sizing-content w-full resize-none overflow-hidden rounded-2xl border border-transparent bg-card px-4 py-3 font-semibold tracking-tight shadow-panel outline-none transition-[border-color,box-shadow] duration-150 placeholder:font-medium placeholder:text-muted-foreground/70 hover:border-border focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 motion-reduce:transition-none dark:border-border";
/** Same height and look as the dropdowns (AppSelect). */
export const DATE_INPUT =
  "h-10 w-full min-w-0 rounded-xl border border-transparent bg-muted px-3.5 text-sm outline-none transition-[background-color,border-color,box-shadow] duration-150 hover:bg-accent focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 md:h-9";

/**
 * Silent save for edits in the panel: shows "Saving…" / "Saved" at the top
 * instead of a toast for every keystroke-sized change. Errors still appear
 * as a toast. Destructive actions use useQuickAction (toast with Undo).
 */
function useSilentSave() {
  const { t } = useI18n();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);

  function save(task: () => Promise<QuickActionResult>) {
    setSaved(false);
    startTransition(async () => {
      const result = await task();
      if (result.error) toast({ message: result.error, tone: "error" });
      else setSaved(true);
    });
  }

  const status = pending ? t.common.saving : saved ? t.card.saved : "";
  return { save, status };
}

/** "1 Dec 2026, 21:29" in the viewer's time zone (the server renders its own zone first, hence suppressHydrationWarning). */
function formatMoment(iso: string, locale: Locale): string {
  return new Date(iso).toLocaleString(INTL_LOCALE[locale], {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * The card details panel. It is open while the address has ?card=<id>; the
 * server page loads that card and renders this panel. Every change goes
 * through a Server Action, after which the page (and this panel) refresh.
 *
 * Layout: a wide sheet from the right. The main area holds the title,
 * description, blocked note and the checklist; the side area holds the
 * card's properties. On phones the properties sit right under the title.
 */
export function CardPanel({
  card,
  columns,
  tags,
  boards = [],
  board = null,
  neighbours = { previous: null, next: null },
  activity = [],
  viewerId,
  people,
  assignable = [],
  readOnly = false,
  loading = false,
}: {
  card: CardDetail;
  /** The board's columns (empty for an inbox card). */
  columns: ColumnOption[];
  tags: TagInfo[];
  /** Boards the card can be moved to (for a board card: the same owner's boards you can edit, this one included). */
  boards?: { id: string; name: string; color?: string }[];
  board?: PanelBoard | null;
  /** The cards before and after this one (board order), for the arrows at the top. */
  neighbours?: { previous: string | null; next: string | null };
  /** This card's latest changes (Activity tab). */
  activity?: ActivityEntry[];
  /** The signed-in person (their comments can be edited). */
  viewerId: string;
  /** Names and photos of people who may have commented. */
  people: Record<string, CommentPerson>;
  /** People on the board who can be assigned (owner and members); empty for inbox cards. */
  assignable?: { id: string; name: string; avatarUrl: string | null }[];
  /** A viewer of a shared board: everything is shown, nothing can be changed. */
  readOnly?: boolean;
  /**
   * Opened the moment a card is clicked (opening-card.tsx), before its details
   * arrive: what the board already knows (title, column, priority, dates, tags,
   * people) is shown in place, the rest as grey placeholders, and nothing can be
   * changed yet. The finished panel then takes over in the same spot.
   */
  loading?: boolean;
}) {
  const { t, locale } = useI18n();
  // Set when this card was clicked and its placeholder panel is already showing.
  const { opening, setOpening } = useOpeningCard();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const toast = useToast();
  const { save, status } = useSilentSave();
  const { run, pending } = useQuickAction();
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Closing keeps the rest of the address (e.g. the board's search and filters).
  // While loading, closing also forgets the click and cancels the pending page load.
  const close = () => {
    if (loading) setOpening(null);
    router.replace(hrefWith(pathname, searchParams, { card: null }), {
      scroll: false,
    });
  };
  const cardHref = (id: string) => hrefWith(pathname, searchParams, { card: id });
  const update = (changes: Parameters<typeof updateCardAction>[1]) => save(() => updateCardAction(card.id, changes));
  const column = columns.find((c) => c.id === card.columnId);
  // While loading, the fields show the card but cannot be changed yet (nothing typed gets lost).
  const locked = readOnly || loading;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(new URL(cardHref(card.id), window.location.origin).href);
      toast({ message: t.card.linkCopied, tone: "default" });
    } catch {
      toast({
        message: t.card.copyFailed,
        tone: "error",
      });
    }
  }

  const toolbar = (
    <>
      <Breadcrumb board={board} column={column ?? null} />
      <div className="ml-auto flex shrink-0 items-center gap-0.5">
        <span className="mr-2 text-xs text-muted-foreground max-sm:sr-only" aria-live="polite">
          {status}
        </span>
        <NeighbourLink href={neighbours.previous && cardHref(neighbours.previous)} label={t.card.previous}>
          <ChevronLeft className="size-5" aria-hidden="true" />
        </NeighbourLink>
        <NeighbourLink href={neighbours.next && cardHref(neighbours.next)} label={t.card.next}>
          <ChevronRight className="size-5" aria-hidden="true" />
        </NeighbourLink>
        <button type="button" onClick={copyLink} aria-label={t.card.copyLink} className={TOOL_BUTTON}>
          <Link2 className="size-5" aria-hidden="true" />
        </button>
        {/* Everyone can export; archiving and deleting need edit rights. */}
        {!loading && (
          <Menu.Root onOpenChange={(open) => !open && setConfirmDelete(false)}>
            <Menu.Trigger
              aria-label={t.card.moreActions}
              className={cn(TOOL_BUTTON, "data-popup-open:bg-muted")}
            >
              <MoreHorizontal className="size-5" aria-hidden="true" />
            </Menu.Trigger>
            <Menu.Portal>
              {/* Above the panel (z-50), or the menu would open behind it. */}
              <Menu.Positioner sideOffset={4} align="end" className="z-[60] outline-none">
                <Menu.Popup className={cn(POPUP, "w-64")}>
                  <ExportItems
                    what="card"
                    onPick={(format) => startDownload(`/cards/${card.id}/export?format=${format}`)}
                  />
                  {!readOnly && (
                    <>
                      <Menu.Separator className="my-1 h-px bg-border" />
                      <Menu.Item
                        className={MENU_ITEM}
                        disabled={pending}
                        onClick={() =>
                          // The copy opens right away, so it can be renamed or changed.
                          run(
                            () => duplicateCardAction(card.id),
                            t.card.duplicated(card.title),
                            (result) => result.cardId && router.replace(cardHref(result.cardId), { scroll: false }),
                          )
                        }
                      >
                        <Copy className="size-4" aria-hidden="true" /> {t.card.duplicate}
                      </Menu.Item>
                      <Menu.Item
                        className={MENU_ITEM}
                        disabled={pending}
                        onClick={() => run(() => archiveCardAction(card.id), t.board.cardArchived(card.title), close)}
                      >
                        <Archive className="size-4" aria-hidden="true" /> {t.board.archive}
                      </Menu.Item>
                      <Menu.Separator className="my-1 h-px bg-border" />
                      {confirmDelete ? (
                        <Menu.Item
                          className={cn(MENU_ITEM, "font-medium text-destructive")}
                          disabled={pending}
                          onClick={() =>
                            run(
                              () => deleteCardPermanentlyAction(card.id),
                              t.board.cardDeleted(card.title),
                              close,
                            )
                          }
                        >
                          <Trash2 className="size-4" aria-hidden="true" /> {t.board.yesDeleteForever}
                        </Menu.Item>
                      ) : (
                        <Menu.Item
                          className={cn(MENU_ITEM, "text-destructive")}
                          closeOnClick={false}
                          onClick={() => setConfirmDelete(true)}
                        >
                          <Trash2 className="size-4" aria-hidden="true" /> {t.board.deletePermanently}
                        </Menu.Item>
                      )}
                    </>
                  )}
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        )}
      </div>
    </>
  );

  return (
    <PanelShell
      title={t.card.details}
      toolbar={toolbar}
      wide
      instant={!loading && opening?.card.id === card.id}
      onClose={close}
      // Return focus to the card that was opened, so keyboard users keep their place.
      returnFocusTo={`[data-card-id="${card.id}"] a`}
    >
      <div aria-busy={loading || undefined} className="grid grid-cols-1 gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        {/* Title and description (first on every screen size) */}
        <ReadOnly when={locked} className="flex min-w-0 flex-col gap-2 lg:col-start-1">
          {/* key = value: the field resets to the saved value after each refresh or undo */}
          <textarea
            key={`title:${card.title}`}
            defaultValue={card.title}
            aria-label={t.card.title}
            maxLength={200}
            rows={2}
            onBlur={(e) => {
              const title = e.currentTarget.value.trim();
              if (title && title !== card.title) update({ title });
              else e.currentTarget.value = card.title;
            }}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), e.currentTarget.blur())}
            className={cn(TITLE_FIELD, "text-xl md:text-2xl")}
          />
          {loading ? (
            <Pulse className="h-28" />
          ) : (
          <textarea
            key={`desc:${card.updatedAt}`}
            defaultValue={card.description}
            aria-label={t.card.description}
            rows={3}
            maxLength={10_000}
            placeholder={t.card.descriptionPlaceholder}
            onBlur={(e) => e.currentTarget.value !== card.description && update({ description: e.currentTarget.value })}
            className="field-sizing-content min-h-20 w-full resize-y rounded-2xl border border-transparent bg-card px-4 py-3 shadow-panel text-sm leading-relaxed outline-none hover:border-border focus-visible:border-ring focus-visible:bg-card focus-visible:ring-3 focus-visible:ring-ring/30"
          />
          )}
        </ReadOnly>

        {/* Properties: right column on wide screens, right under the title on phones */}
        <aside aria-label={t.card.properties} className="flex flex-col gap-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <ReadOnly when={locked} className="flex flex-col gap-1 rounded-2xl bg-card p-3 shadow-panel dark:border">
            {card.boardId === null ? (
              // An inbox card picks a BOARD; it lands in that board's first column.
              <Property icon={CircleDot} label={t.card.board} htmlFor="card-column">
                <AppSelect
                  id="card-column"
                  defaultValue={INBOX}
                  options={[
                    { value: INBOX, label: t.common.inbox },
                    ...boards.map((option) => ({
                      value: option.id,
                      label: option.name,
                    })),
                  ]}
                  onValueChange={(boardId) => {
                    const target = boards.find((b) => b.id === boardId);
                    if (target)
                      run(
                        () => moveCardToBoardAction(card.id, target.id),
                        t.inbox.moved(card.title, target.name),
                        close,
                      );
                  }}
                />
              </Property>
            ) : (
              <>
                {boards.length > 1 && (
                  // Another board of the same owner: the card goes to the bottom of its first column.
                  <Property icon={LayoutGrid} label={t.card.board} htmlFor="card-board">
                    <AppSelect
                      id="card-board"
                      key={`board:${card.boardId}`}
                      defaultValue={card.boardId}
                      options={boards.map((option) => {
                        const dot = asPaletteColor(option.color);
                        return { value: option.id, label: option.name, dot: dot ? DOT_COLOR[dot] : undefined };
                      })}
                      onValueChange={(boardId) => {
                        const target = boards.find((b) => b.id === boardId);
                        if (target && target.id !== card.boardId)
                          run(
                            () => moveCardToBoardAction(card.id, target.id),
                            card.tagIds.length > 0 || card.assigneeIds.length > 0
                              ? t.card.movedToBoardCleared(card.title, target.name)
                              : t.inbox.moved(card.title, target.name),
                            close,
                          );
                      }}
                    />
                  </Property>
                )}
                <Property icon={CircleDot} label={t.card.status} htmlFor="card-column">
                  <AppSelect
                    id="card-column"
                    key={`column:${card.columnId}`}
                    defaultValue={card.columnId ?? ""}
                    options={[
                      ...columns.map((option) => {
                        const dot = asPaletteColor(option.color);
                        return { value: option.id, label: option.name, dot: dot ? DOT_COLOR[dot] : undefined };
                      }),
                      { value: INBOX, label: t.common.inbox },
                    ]}
                    onValueChange={(columnId) =>
                      columnId === INBOX
                        ? // Leaving the board is a bigger change: a toast with Undo (tags are removed too).
                          run(
                            () => moveCardAction(card.id, null, null, 1000),
                            t.card.movedToInbox(card.title),
                            close,
                          )
                        : save(() => moveCardAction(card.id, card.boardId, columnId, 1000))
                    }
                  />
                </Property>
              </>
            )}

            <Property icon={Flag} label={t.card.priority} htmlFor="card-priority">
              <AppSelect
                id="card-priority"
                key={`priority:${card.priority}`}
                defaultValue={card.priority}
                options={priorityOptions(t.badges.priorityOption)}
                onValueChange={(priority) => update({ priority: priority as Priority })}
              />
            </Property>

            <Property icon={CalendarDays} label={t.card.dueDate} htmlFor="card-due">
              {/* The clear button sits inside the field. */}
              <div className="relative">
                <input
                  id="card-due"
                  type="date"
                  key={`due:${card.dueDate}`}
                  defaultValue={card.dueDate ?? ""}
                  onChange={(e) => update({ dueDate: e.currentTarget.value || null })}
                  className={cn(DATE_INPUT, card.dueDate && "pr-9")}
                />
                {card.dueDate && (
                  <button
                    type="button"
                    aria-label={t.card.clearDueDate}
                    onClick={() => update({ dueDate: null })}
                    className="absolute top-1/2 right-1 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </Property>

            <Property icon={Clock} label={t.card.estimate} htmlFor="card-estimate">
              <EstimateInput
                id="card-estimate"
                minutes={card.estimateMinutes}
                onChange={(estimateMinutes) => update({ estimateMinutes })}
              />
            </Property>

            <Property icon={Timer} label={t.time.tracked}>
              {loading ? <Pulse muted className="h-9 w-36 rounded-full" /> : <TimeTracked card={card} readOnly={readOnly} />}
            </Property>

            <Property icon={Tag} label={t.card.tags}>
              {tags.length === 0 ? (
                <p className="py-2 text-sm text-muted-foreground">
                  {card.boardId === null ? t.card.tagNeedsBoard : t.card.noTags}
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5 py-1.5" role="group" aria-label={t.card.tags}>
                  {tags.map((tag) => {
                    const on = card.tagIds.includes(tag.id);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        aria-pressed={on}
                        disabled={pending}
                        onClick={() =>
                          run(
                            () => (on ? removeTagFromCardAction(card.id, tag.id) : addTagToCardAction(card.id, tag.id)),
                            on ? t.card.tagRemoved(tag.name) : t.card.tagAdded(tag.name),
                          )
                        }
                        className={cn(
                          "rounded-md focus-visible:outline-2 focus-visible:outline-ring",
                          !on && "opacity-45 grayscale hover:opacity-80",
                        )}
                      >
                        <TagChip name={tag.name} color={tag.color} className="text-sm" />
                      </button>
                    );
                  })}
                </div>
              )}
            </Property>

            {card.boardId !== null && assignable.length > 0 && (
              <Property icon={Users} label={t.card.assignees}>
                <Assignees cardId={card.id} assigneeIds={card.assigneeIds} people={assignable} />
              </Property>
            )}
          </ReadOnly>

          {loading ? (
            <Pulse className="h-24" />
          ) : (
          <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-2.5 rounded-2xl bg-card p-4 text-sm shadow-panel dark:border">
            <dt className="flex items-center gap-2 text-muted-foreground">
              <History className="size-4" aria-hidden="true" /> {t.card.created}
            </dt>
            <dd suppressHydrationWarning>{formatMoment(card.createdAt, locale)}</dd>
            <dt className="flex items-center gap-2 text-muted-foreground">
              <Pencil className="size-4" aria-hidden="true" /> {t.card.updated}
            </dt>
            <dd suppressHydrationWarning>{formatMoment(card.updatedAt, locale)}</dd>
            {board && card.number !== null && (
              <>
                <dt className="flex items-center gap-2 text-muted-foreground">
                  <Hash className="size-4" aria-hidden="true" /> {t.card.cardId}
                </dt>
                <dd className="font-medium tabular-nums">{cardRef(board.key, card.number)}</dd>
              </>
            )}
          </dl>
          )}
        </aside>

        {/* Everything else: blocked note, checklist, links, photos */}
        {loading ? (
          <div className="flex min-w-0 flex-col gap-6 lg:col-start-1">
            <Pulse className="h-20" />
            <Pulse className="h-11 w-full max-w-md rounded-full" />
            <Pulse className="h-40" />
          </div>
        ) : (
        <div className="flex min-w-0 flex-col gap-6 lg:col-start-1">
          <ReadOnly
            when={locked}
            className={cn(
              "flex flex-col gap-2 rounded-2xl p-4",
              card.blockedReason ? "bg-pal-red-soft" : "bg-card shadow-panel dark:border",
            )}
          >
            <label
              htmlFor="card-blocked"
              className={cn(
                "flex items-center gap-2 text-sm font-medium",
                card.blockedReason ? "text-pal-red-text" : "text-muted-foreground",
              )}
            >
              <AlertTriangle className="size-4" aria-hidden="true" />
              {card.blockedReason ? t.card.blocked : t.card.notBlocked}
            </label>
            <input
              id="card-blocked"
              key={`blocked:${card.blockedReason}`}
              defaultValue={card.blockedReason ?? ""}
              maxLength={500}
              placeholder={t.card.blockedPlaceholder}
              onBlur={(e) => {
                const value = e.currentTarget.value.trim();
                if (value !== (card.blockedReason ?? "")) update({ blockedReason: value });
              }}
              className={FIELD}
            />
          </ReadOnly>

          <SectionTabs
            tabs={[
              {
                id: "checklist",
                icon: ListChecks,
                label: t.card.checklist,
                count:
                  card.checklist.length > 0
                    ? `${card.checklist.filter((item) => item.done).length}/${card.checklist.length}`
                    : undefined,
                content: (
                  <ReadOnly when={locked}>
                    <Checklist card={card} />
                  </ReadOnly>
                ),
              },
              {
                id: "comments",
                icon: MessageSquare,
                label: t.card.comments,
                count: card.comments.length > 0 ? String(card.comments.length) : undefined,
                content: (
                  <ReadOnly when={locked}>
                    <CardComments cardId={card.id} comments={card.comments} viewerId={viewerId} people={people} />
                  </ReadOnly>
                ),
              },
              {
                id: "time",
                icon: Timer,
                label: t.time.tab,
                count: totalTracked(card.timeEntries) > 0 ? formatTracked(totalTracked(card.timeEntries)) : undefined,
                content: (
                  <CardTime
                    cardId={card.id}
                    entries={card.timeEntries}
                    viewerId={viewerId}
                    people={people}
                    readOnly={readOnly}
                  />
                ),
              },
              {
                id: "activity",
                icon: History,
                label: t.card.activity,
                content: <CardActivity entries={activity} />,
              },
            ]}
          />

          <ReadOnly when={locked}>
            <Links card={card} />
          </ReadOnly>
          <ReadOnly when={locked}>
            <CardAttachments cardId={card.id} photos={card.photos} files={card.files} />
          </ReadOnly>
        </div>
        )}
      </div>
    </PanelShell>
  );
}

/** A grey placeholder block while a card's details load (muted: inside a white box). */
function Pulse({ className, muted = false }: { className?: string; muted?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "animate-pulse rounded-2xl motion-reduce:animate-none",
        muted ? "bg-muted" : "bg-card shadow-panel dark:border",
        className,
      )}
    />
  );
}

const TOOL_BUTTON =
  "flex size-10 items-center justify-center rounded-full text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-40";
const MENU_ITEM = "flex min-h-10 items-center gap-2 rounded-xl px-2 text-sm outline-none data-highlighted:bg-muted";

/** "Game / ● In progress" (or "Inbox") at the top of the panel. */
function Breadcrumb({ board, column }: { board: PanelBoard | null; column: ColumnOption | null }) {
  const { t } = useI18n();
  const columnColor = asPaletteColor(column?.color);
  return (
    <nav aria-label={t.card.where} className="flex min-w-0 items-center gap-2 text-sm">
      {board ? (
        <BoardIcon icon={board.icon} color={board.color} className="size-[18px] shrink-0" />
      ) : (
        <Inbox className="size-[18px] shrink-0 text-muted-foreground" aria-hidden="true" />
      )}
      <span className="truncate font-medium max-sm:sr-only">{board?.name ?? t.common.inbox}</span>
      {column && (
        <>
          <span aria-hidden="true" className="text-muted-foreground">
            /
          </span>
          {/* The column's own color (as on the board), or neutral when it has none. */}
          <span
            className={cn(
              "inline-flex min-w-0 items-center gap-1.5 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium",
            )}
          >
            <span
              aria-hidden="true"
              className={cn("size-2 shrink-0 rounded-full", columnColor ? DOT_COLOR[columnColor] : "bg-muted-foreground")}
            />
            <span className="truncate">{column.name}</span>
          </span>
        </>
      )}
    </nav>
  );
}

/** A previous / next arrow; greyed out at the ends. */
function NeighbourLink({ href, label, children }: { href: string | null; label: string; children: ReactNode }) {
  if (!href) {
    return (
      <span aria-hidden="true" className={cn(TOOL_BUTTON, "pointer-events-none opacity-30")}>
        {children}
      </span>
    );
  }
  return (
    <Link href={href} scroll={false} replace aria-label={label} className={TOOL_BUTTON}>
      {children}
    </Link>
  );
}

/** One row of the properties box: icon and label on the left, the control on the right. */
function Property({
  icon: Icon,
  label,
  htmlFor,
  children,
}: {
  icon: typeof Flag;
  label: string;
  htmlFor?: string;
  children: ReactNode;
}) {
  const labelClass = "flex min-h-10 items-center gap-2 text-sm text-muted-foreground";
  return (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] items-start gap-2">
      {htmlFor ? (
        <label htmlFor={htmlFor} className={labelClass}>
          <Icon className="size-4 shrink-0" aria-hidden="true" /> {label}
        </label>
      ) : (
        <span className={labelClass}>
          <Icon className="size-4 shrink-0" aria-hidden="true" /> {label}
        </span>
      )}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export type SectionTab = {
  id: string;
  icon: typeof Flag;
  label: string;
  /** Shown in a small pill next to the label, e.g. "2/5" or "3". */
  count?: string | undefined;
  content: ReactNode;
};

/**
 * Tabs inside the panel (Checklist, Comments, Activity). Arrow keys move
 * between tabs, as screen-reader users expect from a tab list.
 */
export function SectionTabs({ tabs }: { tabs: SectionTab[] }) {
  const { t } = useI18n();
  const base = useId();
  const [active, setActive] = useState(tabs[0]?.id ?? "");
  const current = tabs.find((tab) => tab.id === active) ?? tabs[0];

  function onKeyDown(event: React.KeyboardEvent, index: number) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const next = tabs[(index + (event.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    if (!next) return;
    setActive(next.id);
    document.getElementById(`${base}-tab-${next.id}`)?.focus();
  }

  return (
    <div className="flex flex-col gap-4">
      <div
        role="tablist"
        aria-label={t.card.sections}
        className="flex w-max max-w-full gap-1 overflow-x-auto rounded-full bg-card p-1 shadow-panel [scrollbar-width:none] dark:border"
      >
        {tabs.map((tab, index) => {
          const selected = tab.id === current?.id;
          return (
            <button
              key={tab.id}
              id={`${base}-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`${base}-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(tab.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={cn(
                "flex h-10 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring md:h-9",
                selected && "bg-ink font-medium text-ink-foreground hover:text-ink-foreground",
              )}
            >
              <tab.icon className="size-4" aria-hidden="true" />
              {tab.label}
              {tab.count && (
                <span className={cn("rounded-full px-1.5 text-xs tabular-nums", selected ? "bg-ink-foreground/15" : "bg-muted")}>
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {current && (
        <div role="tabpanel" id={`${base}-panel-${current.id}`} aria-labelledby={`${base}-tab-${current.id}`}>
          {current.content}
        </div>
      )}
    </div>
  );
}

/**
 * The first element matching `selector` that is actually on screen. The List view
 * renders phone rows and a desktop table and hides one with CSS, so the first
 * match in the page may be invisible (and can't take focus).
 */
function firstVisible(selector: string): HTMLElement | null {
  const matches = document.querySelectorAll<HTMLElement>(selector);
  return Array.from(matches).find((element) => element.checkVisibility()) ?? null;
}

/**
 * The slide-in frame shared by the card panel and the new-card panel:
 * backdrop, a top bar (a title, or a custom toolbar), scrolling body and an
 * optional footer. `wide` is the card panel's large sheet.
 */
export function PanelShell({
  title,
  status,
  toolbar,
  wide = false,
  instant = false,
  onClose,
  returnFocusTo,
  footer,
  children,
}: {
  title: string;
  status?: string;
  /** Replaces the visible title in the top bar (the title is still read by screen readers). */
  toolbar?: ReactNode;
  wide?: boolean;
  /** Already on screen as a placeholder (opening-card.tsx): appear without sliding in again. */
  instant?: boolean;
  onClose: () => void;
  /** CSS selector of the element that gets focus back when the panel closes. */
  returnFocusTo: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        {/* Opening: the sheet glides in on a soft spring while the page dims. Closing is quicker. */}
        <Dialog.Backdrop
          className={cn(
            "fixed inset-0 z-40 bg-black/25 transition-opacity duration-(--duration-slow) ease-(--ease-out) data-ending-style:opacity-0 data-ending-style:duration-(--duration-base) data-starting-style:opacity-0 motion-reduce:transition-none dark:bg-black/50",
            instant && "data-starting-style:opacity-100",
          )}
        />
        <Dialog.Popup
          finalFocus={() => firstVisible(returnFocusTo) ?? true}
          className={cn(
            "fixed inset-y-0 right-0 z-50 flex w-full flex-col bg-background shadow-2xl outline-none transition-[translate,opacity] duration-(--duration-slow) ease-(--ease-spring) will-change-transform data-ending-style:translate-x-full data-ending-style:duration-(--duration-base) data-ending-style:ease-(--ease-in) data-starting-style:translate-x-full motion-reduce:transition-none motion-reduce:data-starting-style:translate-x-0 motion-reduce:data-ending-style:translate-x-0 dark:sm:border-l",
            wide ? "sm:max-w-3xl md:inset-y-2 md:right-2 md:overflow-hidden md:rounded-3xl lg:max-w-5xl dark:md:border" : "sm:max-w-lg",
            instant && "data-starting-style:translate-x-0",
          )}
        >
          <header className="flex items-center gap-2 px-4 py-2.5 md:px-6">
            <Dialog.Title
              className={cn("flex-1 truncate text-sm font-medium text-muted-foreground", toolbar && "sr-only")}
            >
              {title}
            </Dialog.Title>
            {toolbar}
            {!toolbar && (
              <span className="text-xs text-muted-foreground" aria-live="polite">
                {status}
              </span>
            )}
            <Dialog.Close aria-label={t.card.closePanel(title)} className={TOOL_BUTTON}>
              <X className="size-5" aria-hidden="true" />
            </Dialog.Close>
          </header>
          <div className={cn("flex flex-1 flex-col gap-6 overflow-y-auto px-4 py-5", wide && "md:px-8 md:py-6")}>
            {children}
          </div>
          {footer && <footer className="flex flex-wrap items-center gap-2 border-t bg-card px-4 py-3">{footer}</footer>}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      {htmlFor ? (
        <label htmlFor={htmlFor} className={LABEL}>
          {label}
        </label>
      ) : (
        <span className={LABEL}>{label}</span>
      )}
      {children}
    </div>
  );
}

// --- Checklist ------------------------------------------------------------------

function Checklist({ card }: { card: CardDetail }) {
  const { t } = useI18n();
  const { run, pending } = useQuickAction();
  const { save } = useSilentSave();
  const done = card.checklist.filter((item) => item.done).length;

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const input = form.elements.namedItem("text");
    const text = input instanceof HTMLInputElement ? input.value.trim() : "";
    if (!text) return;
    run(
      () => addChecklistItemAction(card.id, text),
      "Checklist item added.",
      () => form.reset(),
    );
  }

  return (
    <section className="flex flex-col gap-2" aria-labelledby="checklist-heading">
      <h3 id="checklist-heading" className="sr-only">
        {t.card.checklist} {card.checklist.length > 0 && `(${done}/${card.checklist.length})`}
      </h3>
      <ul className="flex flex-col gap-1">
        {card.checklist.map((item) => (
          <li key={item.id} className="group flex items-center gap-2">
            <input
              type="checkbox"
              checked={item.done}
              aria-label={t.card.itemDone(item.text)}
              onChange={(e) =>
                save(() =>
                  updateChecklistItemAction(item.id, {
                    done: e.currentTarget.checked,
                  }),
                )
              }
              className="size-4 shrink-0 accent-primary"
            />
            <input
              key={`${item.id}:${item.text}`}
              defaultValue={item.text}
              maxLength={300}
              aria-label={t.card.itemText}
              onBlur={(e) => {
                const text = e.currentTarget.value.trim();
                if (text && text !== item.text) save(() => updateChecklistItemAction(item.id, { text }));
                else e.currentTarget.value = item.text;
              }}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              className={cn(
                "min-w-0 flex-1 rounded px-1 py-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                item.done && "text-muted-foreground line-through",
              )}
            />
            <button
              type="button"
              disabled={pending}
              aria-label={t.card.removeItem(item.text)}
              onClick={() => run(() => deleteChecklistItemAction(item.id), "Checklist item removed.")}
              className="flex size-8 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-destructive focus-visible:outline-2 focus-visible:outline-ring md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="flex gap-2">
        <input
          name="text"
          maxLength={300}
          placeholder={t.card.addItemPlaceholder}
          aria-label={t.card.newItem}
          className={FIELD}
        />
        <Button type="submit" variant="outline" size="icon" aria-label={t.card.addItem} disabled={pending}>
          <Plus aria-hidden="true" />
        </Button>
      </form>
    </section>
  );
}

// --- Links ----------------------------------------------------------------------

function Links({ card }: { card: CardDetail }) {
  const { t } = useI18n();
  const { run, pending } = useQuickAction();

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const url = String(data.get("url") ?? "").trim();
    const label = String(data.get("label") ?? "").trim();
    if (!url) return;
    run(
      () => addLinkAction(card.id, url, label),
      "Link added.",
      () => form.reset(),
    );
  }

  return (
    <section className="flex flex-col gap-2" aria-labelledby="links-heading">
      <h3 id="links-heading" className="flex items-center gap-2 text-sm font-semibold">
        {t.card.links}
      </h3>
      <ul className="flex flex-col gap-1">
        {card.links.map((link) => (
          <li key={link.id} className="group flex items-center gap-2">
            {/* Only http/https links are ever stored (checked twice: zod and the database). */}
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-w-0 flex-1 items-center gap-2 rounded px-1 py-1 text-sm text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            >
              <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{link.label ?? link.url}</span>
            </a>
            <button
              type="button"
              disabled={pending}
              aria-label={t.card.removeLink(link.label ?? link.url)}
              onClick={() => run(() => deleteLinkAction(link.id), "Link removed.")}
              className="flex size-8 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-destructive focus-visible:outline-2 focus-visible:outline-ring md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_10rem_auto]">
        <input
          name="url"
          type="url"
          inputMode="url"
          placeholder="https://…"
          aria-label={t.card.linkAddress}
          className={FIELD}
        />
        <input name="label" maxLength={100} placeholder={t.card.linkLabelPlaceholder} aria-label={t.card.linkLabel} className={FIELD} />
        <Button type="submit" variant="outline" disabled={pending}>
          <Plus aria-hidden="true" /> {t.card.add}
        </Button>
      </form>
    </section>
  );
}

/**
 * Read-only wrapper: a <fieldset disabled> switches off every field and button
 * inside it at once (the browser does it), for viewers of a shared board.
 * The database refuses their changes anyway; this only makes it visible.
 */
function ReadOnly({ when, className, children }: { when: boolean; className?: string; children: ReactNode }) {
  return (
    <fieldset disabled={when} className={cn("m-0 min-w-0 border-0 p-0", className)}>
      {children}
    </fieldset>
  );
}

/** Who works on the card: people on the board, toggled like tags (Undo in the toast). */
function Assignees({
  cardId,
  assigneeIds,
  people,
}: {
  cardId: string;
  assigneeIds: string[];
  people: { id: string; name: string; avatarUrl: string | null }[];
}) {
  const { t } = useI18n();
  const { run, pending } = useQuickAction();
  return (
    <div className="flex flex-wrap gap-1.5 py-1" role="group" aria-label={t.card.assignees}>
      {people.map((person) => {
        const on = assigneeIds.includes(person.id);
        return (
          <button
            key={person.id}
            type="button"
            aria-pressed={on}
            disabled={pending}
            title={on ? t.card.unassign(person.name) : t.card.assign(person.name)}
            onClick={() =>
              run(
                () => setAssigneeAction(cardId, person.id, !on),
                on ? t.card.unassigned(person.name) : t.card.assigned(person.name),
              )
            }
            className={cn(
              "flex items-center gap-1.5 rounded-full border py-0.5 pr-2.5 pl-0.5 text-xs focus-visible:outline-2 focus-visible:outline-ring",
              on
                ? "border-transparent bg-ink font-medium text-ink-foreground"
                : "text-muted-foreground opacity-70 hover:opacity-100",
            )}
          >
            <Avatar name={person.name} src={person.avatarUrl} size="sm" className="ring-0" decorative />
            <span className="max-w-24 truncate">{person.name}</span>
          </button>
        );
      })}
    </div>
  );
}
