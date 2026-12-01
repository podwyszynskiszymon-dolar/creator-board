"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Archive, ExternalLink, Plus, Trash2, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";

import { AppSelect } from "@/components/app-select";
import { TagChip } from "@/components/card-badges";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { useQuickAction } from "@/components/use-quick-action";
import { PRIORITIES, type Priority } from "@/lib/schemas/cards";
import { hrefWith } from "@/lib/url-params";
import { cn } from "@/lib/utils";
import type { CardDetail } from "@/server/services/cards";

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
  removeTagFromCardAction,
  updateCardAction,
  updateChecklistItemAction,
} from "../../cards/actions";

import { CardPhotos } from "./card-photos";
import { EstimateInput } from "./estimate-input";
import type { TagInfo } from "./card-tile";

type ColumnOption = { id: string; name: string };

/** Select value meaning "the inbox" (not a real id, so it can never clash with one). */
const INBOX = "inbox";

const PRIORITY_LABEL: Record<Priority, string> = { none: "No priority", low: "Low", medium: "Medium", high: "High" };
const PRIORITY_DOT: Record<Priority, string> = {
  none: "bg-muted-foreground/40",
  low: "bg-blue-500",
  medium: "bg-amber-500",
  high: "bg-red-500",
};

/** Priority choices for the dropdown, with a colored dot each. */
export const PRIORITY_OPTIONS = PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABEL[p], dot: PRIORITY_DOT[p] }));

export const FIELD =
  "w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";
const LABEL = "text-xs font-medium text-muted-foreground";
/** Same height and look as the dropdowns (AppSelect). */
export const DATE_INPUT =
  "h-10 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-sm outline-none transition-colors hover:bg-muted/60 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:h-9";

/**
 * Silent save for edits in the panel: shows "Saving…" / "Saved" at the top
 * instead of a toast for every keystroke-sized change. Errors still appear
 * as a toast. Destructive actions use useQuickAction (toast with Undo).
 */
function useSilentSave() {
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

  const status = pending ? "Saving…" : saved ? "Saved" : "";
  return { save, status };
}

/**
 * The card details panel. It is open while the address has ?card=<id>; the
 * server page loads that card and renders this panel. Every change goes
 * through a Server Action, after which the page (and this panel) refresh.
 */
export function CardPanel({
  card,
  columns,
  tags,
  boards = [],
}: {
  card: CardDetail;
  /** The board's columns (empty for an inbox card). */
  columns: ColumnOption[];
  tags: TagInfo[];
  /** Boards an inbox card can be moved to (only used in the inbox). */
  boards?: { id: string; name: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { save, status } = useSilentSave();
  const { run, pending } = useQuickAction();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const searchParams = useSearchParams();
  // Closing keeps the rest of the address (e.g. the board's search and filters).
  const close = () => router.replace(hrefWith(pathname, searchParams, { card: null }), { scroll: false });
  const update = (changes: Parameters<typeof updateCardAction>[1]) => save(() => updateCardAction(card.id, changes));

  return (
    <PanelShell
      title="Card details"
      status={status}
      onClose={close}
      // Return focus to the card that was opened, so keyboard users keep their place.
      returnFocusTo={`[data-card-id="${card.id}"] a`}
      footer={
        <>
          <Button
            variant="outline"
            size="sm"
            disabled={pending}
            onClick={() => run(() => archiveCardAction(card.id), `Card "${card.title}" archived.`, close)}
          >
            <Archive aria-hidden="true" /> Archive
          </Button>
          {confirmDelete ? (
            <>
              <Button
                variant="destructive"
                size="sm"
                disabled={pending}
                onClick={() =>
                  run(() => deleteCardPermanentlyAction(card.id), `Card "${card.title}" deleted permanently.`, close)
                }
              >
                Yes, delete forever
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
                Cancel
              </Button>
            </>
          ) : (
            <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setConfirmDelete(true)}>
              <Trash2 aria-hidden="true" /> Delete permanently…
            </Button>
          )}
        </>
      }
    >
            {/* key = value: the field resets to the saved value after each refresh or undo */}
            <textarea
              key={`title:${card.title}`}
              defaultValue={card.title}
              aria-label="Title"
              maxLength={200}
              rows={2}
              onBlur={(e) => {
                const title = e.currentTarget.value.trim();
                if (title && title !== card.title) update({ title });
                else e.currentTarget.value = card.title;
              }}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), e.currentTarget.blur())}
              className="w-full resize-none rounded-md bg-transparent px-1 text-lg font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            />

            {/* Two rows of two equal fields from tablet width up; stacked on phones. */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {card.boardId === null ? (
                // An inbox card picks a BOARD; it lands in that board's first column.
                <Field label="Board" htmlFor="card-column">
                  <AppSelect
                    id="card-column"
                    defaultValue={INBOX}
                    options={[
                      { value: INBOX, label: "Inbox" },
                      ...boards.map((board) => ({ value: board.id, label: board.name })),
                    ]}
                    onValueChange={(boardId) => {
                      const board = boards.find((b) => b.id === boardId);
                      if (board) run(() => moveCardToBoardAction(card.id, board.id), `"${card.title}" moved to ${board.name}.`, close);
                    }}
                  />
                </Field>
              ) : (
                <Field label="Column" htmlFor="card-column">
                  <AppSelect
                    id="card-column"
                    key={`column:${card.columnId}`}
                    defaultValue={card.columnId ?? ""}
                    options={[
                      ...columns.map((column) => ({ value: column.id, label: column.name })),
                      { value: INBOX, label: "Inbox" },
                    ]}
                    onValueChange={(columnId) =>
                      columnId === INBOX
                        ? // Leaving the board is a bigger change: a toast with Undo (tags are removed too).
                          run(() => moveCardAction(card.id, null, null, 1000), `"${card.title}" moved to the inbox.`, close)
                        : save(() => moveCardAction(card.id, card.boardId, columnId, 1000))
                    }
                  />
                </Field>
              )}

              <Field label="Priority" htmlFor="card-priority">
                <AppSelect
                  id="card-priority"
                  key={`priority:${card.priority}`}
                  defaultValue={card.priority}
                  options={PRIORITY_OPTIONS}
                  onValueChange={(priority) => update({ priority: priority as Priority })}
                />
              </Field>

              <Field label="Due date" htmlFor="card-due">
                {/* Same height and width as the dropdowns; the clear button sits inside the field. */}
                <div className="relative">
                  <input
                    id="card-due"
                    type="date"
                    key={`due:${card.dueDate}`}
                    defaultValue={card.dueDate ?? ""}
                    onChange={(e) => update({ dueDate: e.currentTarget.value || null })}
                    className={cn(DATE_INPUT, card.dueDate && "pr-8")}
                  />
                  {card.dueDate && (
                    <button
                      type="button"
                      aria-label="Clear due date"
                      onClick={() => update({ dueDate: null })}
                      className="absolute top-1/2 right-1.5 flex size-6 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </Field>

              <Field label="Estimate" htmlFor="card-estimate">
                <EstimateInput
                  id="card-estimate"
                  minutes={card.estimateMinutes}
                  onChange={(estimateMinutes) => update({ estimateMinutes })}
                />
              </Field>
            </div>

            <Field label="Tags">
              {tags.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {card.boardId === null
                    ? "Tags belong to a board: move the card to a board to tag it."
                    : "This board has no tags yet (Board settings → Tags)."}
                </p>
              ) : (
                <div className="flex flex-wrap gap-2" role="group" aria-label="Tags">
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
                            on ? `Tag "${tag.name}" removed.` : `Tag "${tag.name}" added.`,
                          )
                        }
                        className={cn(
                          "rounded focus-visible:outline-2 focus-visible:outline-ring",
                          !on && "opacity-50 grayscale hover:opacity-80",
                        )}
                      >
                        <TagChip name={tag.name} color={tag.color} className="text-sm" />
                      </button>
                    );
                  })}
                </div>
              )}
            </Field>

            <Field label="Description" htmlFor="card-description">
              <textarea
                id="card-description"
                key={`desc:${card.updatedAt}`}
                defaultValue={card.description}
                rows={6}
                maxLength={10_000}
                placeholder="Notes, ideas, details…"
                onBlur={(e) => e.currentTarget.value !== card.description && update({ description: e.currentTarget.value })}
                className={cn(FIELD, "min-h-32 resize-y")}
              />
            </Field>

            <Field label="Blocked by (leave empty if not blocked)" htmlFor="card-blocked">
              <input
                id="card-blocked"
                key={`blocked:${card.blockedReason}`}
                defaultValue={card.blockedReason ?? ""}
                maxLength={500}
                placeholder="e.g. waiting for character art"
                onBlur={(e) => {
                  const value = e.currentTarget.value.trim();
                  if (value !== (card.blockedReason ?? "")) update({ blockedReason: value });
                }}
                className={FIELD}
              />
            </Field>

            <CardPhotos cardId={card.id} photos={card.photos} />
            <Checklist card={card} />
            <Links card={card} />
    </PanelShell>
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
 * backdrop, header with title / save status / close, scrolling body, footer.
 */
export function PanelShell({
  title,
  status,
  onClose,
  returnFocusTo,
  footer,
  children,
}: {
  title: string;
  status?: string;
  onClose: () => void;
  /** CSS selector of the element that gets focus back when the panel closes. */
  returnFocusTo: string;
  footer: ReactNode;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/30 transition-opacity data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup
          finalFocus={() => firstVisible(returnFocusTo) ?? true}
          className="fixed inset-y-0 right-0 z-50 flex w-full flex-col bg-background shadow-2xl outline-none transition-transform duration-200 data-ending-style:translate-x-full data-starting-style:translate-x-full sm:max-w-lg sm:border-l"
        >
          <header className="flex items-center gap-2 border-b px-4 py-3">
            <Dialog.Title className="flex-1 truncate text-sm font-medium text-muted-foreground">{title}</Dialog.Title>
            <span className="text-xs text-muted-foreground" aria-live="polite">
              {status}
            </span>
            <Dialog.Close
              aria-label={`Close ${title.toLowerCase()}`}
              className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <X className="size-5" aria-hidden="true" />
            </Dialog.Close>
          </header>
          <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-4 py-5">{children}</div>
          <footer className="flex flex-wrap items-center gap-2 border-t px-4 py-3">{footer}</footer>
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
  const { run, pending } = useQuickAction();
  const { save } = useSilentSave();
  const done = card.checklist.filter((item) => item.done).length;

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const input = form.elements.namedItem("text");
    const text = input instanceof HTMLInputElement ? input.value.trim() : "";
    if (!text) return;
    run(() => addChecklistItemAction(card.id, text), "Checklist item added.", () => form.reset());
  }

  return (
    <section className="flex flex-col gap-2" aria-labelledby="checklist-heading">
      <h3 id="checklist-heading" className={LABEL}>
        Checklist {card.checklist.length > 0 && `(${done}/${card.checklist.length})`}
      </h3>
      <ul className="flex flex-col gap-1">
        {card.checklist.map((item) => (
          <li key={item.id} className="group flex items-center gap-2">
            <input
              type="checkbox"
              checked={item.done}
              aria-label={`Done: ${item.text}`}
              onChange={(e) => save(() => updateChecklistItemAction(item.id, { done: e.currentTarget.checked }))}
              className="size-4 shrink-0 accent-primary"
            />
            <input
              key={`${item.id}:${item.text}`}
              defaultValue={item.text}
              maxLength={300}
              aria-label="Checklist item text"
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
              aria-label={`Remove checklist item ${item.text}`}
              onClick={() => run(() => deleteChecklistItemAction(item.id), "Checklist item removed.")}
              className="flex size-8 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-destructive focus-visible:outline-2 focus-visible:outline-ring md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="flex gap-2">
        <input name="text" maxLength={300} placeholder="Add an item" aria-label="New checklist item" className={FIELD} />
        <Button type="submit" variant="outline" size="icon" aria-label="Add checklist item" disabled={pending}>
          <Plus aria-hidden="true" />
        </Button>
      </form>
    </section>
  );
}

// --- Links ----------------------------------------------------------------------

function Links({ card }: { card: CardDetail }) {
  const { run, pending } = useQuickAction();

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const url = String(data.get("url") ?? "").trim();
    const label = String(data.get("label") ?? "").trim();
    if (!url) return;
    run(() => addLinkAction(card.id, url, label), "Link added.", () => form.reset());
  }

  return (
    <section className="flex flex-col gap-2" aria-labelledby="links-heading">
      <h3 id="links-heading" className={LABEL}>
        Links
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
              aria-label={`Remove link ${link.label ?? link.url}`}
              onClick={() => run(() => deleteLinkAction(link.id), "Link removed.")}
              className="flex size-8 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-destructive focus-visible:outline-2 focus-visible:outline-ring md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_10rem_auto]">
        <input name="url" type="url" inputMode="url" placeholder="https://…" aria-label="Link address" className={FIELD} />
        <input name="label" maxLength={100} placeholder="Label (optional)" aria-label="Link label" className={FIELD} />
        <Button type="submit" variant="outline" disabled={pending}>
          <Plus aria-hidden="true" /> Add
        </Button>
      </form>
    </section>
  );
}
