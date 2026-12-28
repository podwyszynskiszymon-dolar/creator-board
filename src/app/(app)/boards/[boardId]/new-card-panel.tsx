"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";

import { AppSelect } from "@/components/app-select";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/i18n/client";
import { parseEstimate } from "@/lib/estimate";
import { prioritySchema, type Priority } from "@/lib/schemas/cards";
import { hrefWith, replaceQuery } from "@/lib/url-params";
import { cn } from "@/lib/utils";

import { createCardAction } from "../../cards/actions";

import { DATE_INPUT, Field, PanelShell, priorityOptions, TITLE_FIELD } from "./card-panel";
import { EstimateInput } from "./estimate-input";

const FORM_ID = "new-card-form";

/**
 * The side panel for a new card, open while the address has ?new=<columnId>
 * (NewCardHost below decides when).
 * Nothing is saved until "Create card" (or Enter in the title), so closing
 * the panel leaves nothing behind. After creating, the address switches to
 * ?card=<id> and the full card panel (tags, checklist, links) takes over.
 */
export function NewCardPanel({
  boardId,
  columnId,
  columns,
}: {
  boardId: string;
  columnId: string;
  columns: { id: string; name: string }[];
}) {
  const { t } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [column, setColumn] = useState(columnId);
  const [priority, setPriority] = useState<Priority>("none");
  const [dueDate, setDueDate] = useState("");
  const titleInput = useRef<HTMLTextAreaElement>(null);
  const descriptionInput = useRef<HTMLTextAreaElement>(null);

  const searchParams = useSearchParams();
  // Closing only changes the address (no server request): nothing on the page depends on ?new.
  const close = () => replaceQuery({ new: null });

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = titleInput.current?.value.trim() ?? "";
    if (!title) {
      toast({ message: t.card.giveTitle, tone: "error" });
      titleInput.current?.focus();
      return;
    }
    const description = descriptionInput.current?.value ?? "";
    // Read the estimate as typed: a value we cannot read stops the create.
    const estimate = parseEstimate(String(new FormData(event.currentTarget).get("estimate") ?? ""));
    if (!estimate.ok) {
      toast({ message: estimate.error, tone: "error" });
      document.getElementById("new-card-estimate")?.focus();
      return;
    }

    startTransition(async () => {
      const result = await createCardAction(boardId, column, title, {
        description,
        priority,
        dueDate: dueDate || null,
        estimateMinutes: estimate.minutes,
      });
      if (result.error) {
        toast({ message: result.error, tone: "error" });
        return;
      }
      toast({ message: t.card.cardAdded(title), tone: "default", undoTx: result.undoTx });
      // Open the new card in the full panel, where tags, checklist and links live.
      if (result.cardId) router.replace(hrefWith(pathname, searchParams, { new: null, card: result.cardId }), { scroll: false });
      else close();
    });
  }

  return (
    <PanelShell
      title={t.card.newCard}
      onClose={close}
      returnFocusTo={`[data-add-card="${columnId}"]`}
      footer={
        <>
          <Button type="submit" form={FORM_ID} size="sm" disabled={pending}>
            {pending ? t.card.creating : t.card.createCard}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={close}>
            {t.common.cancel}
          </Button>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={create} className="flex flex-col gap-6">
        <textarea
          ref={titleInput}
          autoFocus
          aria-label={t.card.title}
          placeholder={t.card.cardTitle}
          maxLength={200}
          rows={2}
          onKeyDown={(e) => {
            // Enter creates the card (titles are one line).
            if (e.key === "Enter") {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          className={cn(TITLE_FIELD, "text-lg md:text-xl")}
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t.card.column} htmlFor="new-card-column">
            <AppSelect
              id="new-card-column"
              defaultValue={columnId}
              options={columns.map((c) => ({ value: c.id, label: c.name }))}
              onValueChange={setColumn}
            />
          </Field>
          <Field label={t.card.priority} htmlFor="new-card-priority">
            <AppSelect
              id="new-card-priority"
              defaultValue="none"
              options={priorityOptions(t.badges.priorityOption)}
              onValueChange={(value) => {
                const parsed = prioritySchema.safeParse(value);
                if (parsed.success) setPriority(parsed.data);
              }}
            />
          </Field>
          <Field label={t.card.dueDate} htmlFor="new-card-due">
            <input
              id="new-card-due"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.currentTarget.value)}
              className={DATE_INPUT}
            />
          </Field>
          <Field label={t.card.estimate} htmlFor="new-card-estimate">
            {/* Saved with the card on Create; onChange only tidies the text meanwhile. */}
            <EstimateInput id="new-card-estimate" name="estimate" minutes={null} onChange={() => {}} />
          </Field>
        </div>

        <Field label={t.card.description} htmlFor="new-card-description">
          <Textarea
            id="new-card-description"
            ref={descriptionInput}
            rows={6}
            maxLength={10_000}
            placeholder={t.card.notesPlaceholder}
            className="min-h-32 resize-y"
          />
        </Field>

        <p className="text-xs text-muted-foreground">
          {t.card.laterHint}
        </p>
      </form>
    </PanelShell>
  );
}

/**
 * Shows the new-card panel straight from the address, in the browser. The
 * "+ Add card" links change only the address (pushQueryOnClick), and the board
 * already has its columns, so the panel opens at once instead of waiting for
 * the server to render the page again. A pasted or reloaded ?new= link works too.
 * ?new=first (the phone bar's "+") means the first column. Not while a card is open.
 */
export function NewCardHost({
  boardId,
  columns,
  canEdit,
}: {
  boardId: string;
  columns: { id: string; name: string }[];
  canEdit: boolean;
}) {
  const searchParams = useSearchParams();
  const wanted = searchParams.get("new");
  if (!canEdit || !wanted || searchParams.get("card")) return null;
  const column = wanted === "first" ? columns[0] : columns.find((c) => c.id === wanted);
  if (!column) return null;
  return <NewCardPanel key={column.id} boardId={boardId} columnId={column.id} columns={columns} />;
}
