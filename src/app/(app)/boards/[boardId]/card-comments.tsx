"use client";

import { Bot, Pencil, SendHorizontal, Trash2 } from "lucide-react";
import { useState, type FormEvent, type KeyboardEvent } from "react";

import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useQuickAction } from "@/components/use-quick-action";
import { useI18n } from "@/i18n/client";
import { INTL_LOCALE } from "@/i18n/locales";
import { useToday } from "@/lib/use-today";
import { dayLabel, dayOf } from "@/lib/activity";
import type { CardComment } from "@/server/services/comments";

import { addCommentAction, deleteCommentAction, editCommentAction } from "../../cards/comment-actions";

/** Someone a comment can be from, as the page knows them. */
export type CommentPerson = { name: string; avatarUrl: string | null };

/**
 * The card panel's Comments tab: the conversation (oldest first) and a box to
 * add one (Ctrl/Cmd + Enter sends). Text is shown as plain text, never HTML.
 * You can edit and delete your own comments; Claude's (added through the
 * connector) can be removed from the Activity page with Undo.
 */
export function CardComments({
  cardId,
  comments,
  viewerId,
  people,
}: {
  cardId: string;
  comments: CardComment[];
  viewerId: string;
  /** Names and photos by user id (you, and on shared boards the other members). */
  people: Record<string, CommentPerson>;
}) {
  const { t } = useI18n();
  const { run, pending } = useQuickAction();
  const [draft, setDraft] = useState("");

  function send(event?: FormEvent) {
    event?.preventDefault();
    const body = draft.trim();
    if (!body) return;
    run(() => addCommentAction(cardId, body), "Comment added.", () => setDraft(""));
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) send();
  }

  return (
    <div className="flex flex-col gap-4">
      {comments.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground">{t.card.noComments}</p>
      ) : (
        <ol className="flex flex-col gap-4">
          {comments.map((comment) => (
            <Comment key={comment.id} comment={comment} viewerId={viewerId} people={people} />
          ))}
        </ol>
      )}

      <form onSubmit={send} className="flex items-end gap-2">
        <Avatar name={people[viewerId]?.name ?? t.common.you} src={people[viewerId]?.avatarUrl} size="md" />
        <label className="sr-only" htmlFor={`comment-${cardId}`}>
          {t.card.addComment}
        </label>
        <textarea
          id={`comment-${cardId}`}
          value={draft}
          onChange={(event) => setDraft(event.currentTarget.value)}
          onKeyDown={onKeyDown}
          maxLength={2000}
          rows={1}
          placeholder={t.card.addCommentPlaceholder}
          className="field-sizing-content max-h-48 min-h-11 flex-1 resize-none rounded-2xl border border-transparent bg-muted focus-visible:bg-card px-3 py-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
        />
        <Button type="submit" size="icon" className="size-11" disabled={pending || draft.trim() === ""} aria-label={t.card.sendComment}>
          <SendHorizontal aria-hidden="true" />
        </Button>
      </form>
    </div>
  );
}

function Comment({
  comment,
  viewerId,
  people,
}: {
  comment: CardComment;
  viewerId: string;
  people: Record<string, CommentPerson>;
}) {
  const { t, locale } = useI18n();
  const today = useToday();
  const { run, pending } = useQuickAction();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const mine = comment.authorId === viewerId;
  const person = comment.authorId ? people[comment.authorId] : undefined;
  const name = comment.authorId === null ? t.card.deletedUser : (person?.name ?? t.card.someone);
  // Claude writes through the person's own login, so it is "Claude (via <name>)".
  const byClaude = comment.actor === "claude";
  const local = today !== null;
  const time = new Date(comment.createdAt).toLocaleTimeString(INTL_LOCALE[locale], {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: local ? undefined : "UTC",
  });
  const day = dayLabel(dayOf(comment.createdAt, local), today ?? new Date().toISOString().slice(0, 10), locale);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = String(new FormData(event.currentTarget).get("body") ?? "").trim();
    if (!body || body === comment.body) {
      setEditing(false);
      return;
    }
    run(() => editCommentAction(comment.id, body), "Comment edited.", () => setEditing(false));
  }

  return (
    <li className="flex gap-3">
      {byClaude ? (
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-caramel-soft text-caramel-text">
          <Bot className="size-4" aria-hidden="true" />
        </span>
      ) : (
        <Avatar name={name} src={person?.avatarUrl} decorative />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <span className="font-semibold">{byClaude ? t.card.claudeVia(mine ? t.card.viaYou : name) : mine ? t.common.you : name}</span>
          <span className="text-xs text-muted-foreground">
            {day} · <time dateTime={comment.createdAt}>{time}</time>
            {comment.editedAt && t.card.edited}
          </span>
        </p>
        {editing ? (
          <form onSubmit={save} className="flex flex-col gap-2">
            <textarea
              name="body"
              defaultValue={comment.body}
              maxLength={2000}
              aria-label={t.card.editComment}
              autoFocus
              className="field-sizing-content min-h-20 w-full resize-y rounded-2xl border border-transparent bg-muted focus-visible:bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
            />
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={pending}>
                {t.common.save}
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(false)}>
                {t.common.cancel}
              </Button>
            </div>
          </form>
        ) : (
          <p className="rounded-xl bg-muted/60 px-3 py-2 text-sm whitespace-pre-wrap break-words">{comment.body}</p>
        )}
        {mine && !byClaude && !editing && (
          <div className="flex gap-1">
            {confirmDelete ? (
              <>
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={pending}
                  onClick={() => run(() => deleteCommentAction(comment.id), "Comment deleted.")}
                >
                  {t.card.yesDelete}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
                  {t.common.cancel}
                </Button>
              </>
            ) : (
              <>
                <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setEditing(true)}>
                  <Pencil aria-hidden="true" /> {t.card.edit}
                </Button>
                <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setConfirmDelete(true)}>
                  <Trash2 aria-hidden="true" /> Delete
                </Button>
              </>
            )}
          </div>
        )}
      </div>
    </li>
  );
}
