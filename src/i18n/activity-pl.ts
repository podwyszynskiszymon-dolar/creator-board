/**
 * The Activity sentences in Polish: same rules as the English ones in
 * src/lib/activity.ts, written for Polish grammar. Impersonal past forms
 * ("Utworzono…", "Przeniesiono…") read naturally and avoid guessing the
 * grammatical gender of whoever made the change. Names stay in Polish
 * quotation marks („…”), so their own case never has to change.
 */

import { archiveChange, onlyChanged, text, type ActivityStats, type SummaryInput } from "@/lib/activity";

import { plural } from "./locales";

function quoted(value: string | null, fallback: string): string {
  return value ? `„${value}”` : fallback;
}

const n = (count: number, forms: readonly [string, string, string]) => `${count} ${plural(count, forms)}`;

const CARD_FIELD_LABEL: Record<string, string> = {
  description: "opis",
  priority: "priorytet",
  due_date: "termin",
  estimate_minutes: "szacowany czas",
  blocked_reason: "powód blokady",
};

function boardSentence(entry: SummaryInput): string {
  const name = quoted(text(entry.after, "name") ?? text(entry.before, "name"), "tablicę");
  if (entry.action === "insert") return `Utworzono tablicę ${name}`;
  if (entry.action === "delete") return entry.before ? `Usunięto tablicę ${name}` : "Usunięto tablicę na zawsze";
  const archive = archiveChange(entry);
  if (archive) return `${archive === "archived" ? "Zarchiwizowano" : "Przywrócono"} tablicę ${name}`;
  if (entry.changedFields.includes("name")) {
    return `Zmieniono nazwę tablicy ${quoted(text(entry.before, "name"), "")} na ${name}`;
  }
  if (onlyChanged(entry.changedFields, ["position"])) return `Przesunięto tablicę ${name} na pasku bocznym`;
  if (onlyChanged(entry.changedFields, ["color", "icon"])) return `Zmieniono wygląd tablicy ${name}`;
  return `Zmieniono tablicę ${name}`;
}

function columnSentence(entry: SummaryInput): string {
  const name = quoted(text(entry.after, "name") ?? text(entry.before, "name"), "kolumnę");
  if (entry.action === "insert") return `Dodano kolumnę ${name}`;
  if (entry.action === "delete") {
    return entry.rowCount > 1 ? `Usunięto kolumnę ${name} i przeniesiono jej karty` : `Usunięto kolumnę ${name}`;
  }
  if (entry.changedFields.includes("name")) {
    return `Zmieniono nazwę kolumny ${quoted(text(entry.before, "name"), "")} na ${name}`;
  }
  if (onlyChanged(entry.changedFields, ["position"])) return `Przesunięto kolumnę ${name}`;
  if (onlyChanged(entry.changedFields, ["color"])) return `Zmieniono kolor kolumny ${name}`;
  return `Zmieniono kolumnę ${name}`;
}

function tagSentence(entry: SummaryInput): string {
  const name = quoted(text(entry.after, "name") ?? text(entry.before, "name"), "tag");
  if (entry.action === "insert") return `Utworzono tag ${name}`;
  if (entry.action === "delete") return `Usunięto tag ${name}`;
  if (entry.changedFields.includes("name")) return `Zmieniono nazwę tagu ${quoted(text(entry.before, "name"), "")} na ${name}`;
  if (onlyChanged(entry.changedFields, ["color"])) return `Zmieniono kolor tagu ${name}`;
  return `Zmieniono tag ${name}`;
}

function cardSentence(entry: SummaryInput): string {
  const title = quoted(text(entry.after, "title") ?? text(entry.before, "title"), "kartę");
  if (entry.action === "insert") {
    if (text(entry.after, "board_id") === null) return `Dodano kartę ${title} do skrzynki`;
    return entry.toColumn ? `Dodano kartę ${title} do kolumny ${quoted(entry.toColumn, "")}` : `Dodano kartę ${title}`;
  }
  if (entry.action === "delete") return entry.before ? `Usunięto kartę ${title}` : "Usunięto kartę na zawsze";

  const fields = entry.changedFields;
  const archive = archiveChange(entry);
  if (archive) return `${archive === "archived" ? "Zarchiwizowano" : "Przywrócono"} kartę ${title}`;
  if (fields.includes("board_id")) {
    if (text(entry.before, "board_id") === null) {
      return `Przeniesiono kartę ${title} ze skrzynki na tablicę ${quoted(entry.toBoard, "")}`.trimEnd();
    }
    if (text(entry.after, "board_id") === null) return `Przeniesiono kartę ${title} do skrzynki`;
    return `Przeniesiono kartę ${title} na tablicę ${quoted(entry.toBoard, "inną")}`;
  }
  if (fields.includes("column_id")) {
    return `Przeniesiono kartę ${title} z ${quoted(entry.fromColumn, "kolumny")} do ${quoted(entry.toColumn, "innej kolumny")}`;
  }
  if (onlyChanged(fields, ["position"])) {
    return entry.rowCount > 1 ? "Uporządkowano karty w kolumnie" : `Zmieniono kolejność karty ${title}`;
  }
  if (fields.includes("title")) return `Zmieniono tytuł karty ${quoted(text(entry.before, "title"), "")} na ${title}`;
  const labels = fields.map((field) => CARD_FIELD_LABEL[field]).filter((label) => label !== undefined);
  return labels.length > 0 ? `Zmieniono ${labels.join(", ")} karty ${title}` : `Zmieniono kartę ${title}`;
}

function childSentence(entry: SummaryInput): string {
  const card = quoted(entry.cardTitle, "");
  const onCard = card ? ` w karcie ${card}` : "";
  if (entry.entityType === "card_tag") {
    const tag = quoted(entry.tagName, "");
    return entry.action === "delete" ? `Usunięto tag ${tag} z karty ${card}`.trimEnd() : `Dodano tag ${tag} do karty ${card}`.trimEnd();
  }
  if (entry.entityType === "checklist_item") {
    const item = quoted(text(entry.after, "text") ?? text(entry.before, "text"), "");
    if (entry.action === "insert") return `Dodano punkt ${item} do listy kontrolnej${onCard}`;
    if (entry.action === "delete") return `Usunięto punkt ${item} z listy kontrolnej${onCard}`;
    if (entry.changedFields.includes("done")) {
      return `${entry.after?.done === true ? "Odhaczono" : "Cofnięto odhaczenie"} punktu ${item}${onCard}`;
    }
    if (onlyChanged(entry.changedFields, ["position"])) return `Zmieniono kolejność listy kontrolnej${onCard}`;
    return `Zmieniono punkt ${item} listy kontrolnej${onCard}`;
  }
  if (entry.entityType === "card_link") {
    if (entry.action === "insert") return `Dodano link${onCard}`;
    if (entry.action === "delete") return `Usunięto link${onCard}`;
    return `Zmieniono link${onCard}`;
  }
  if (entry.entityType === "card_comment") {
    if (entry.action === "insert") return `Dodano komentarz${onCard}`;
    if (entry.action === "delete") return `Usunięto komentarz${onCard}`;
    return `Zmieniono komentarz${onCard}`;
  }
  if (entry.entityType === "card_assignee") {
    return entry.action === "delete" ? `Usunięto przypisanie osoby${onCard}` : `Przypisano osobę${onCard}`;
  }
  return "Wprowadzono zmianę";
}

/** One change as a Polish sentence (undos start with "Cofnięto: "). */
export function summarizePl(entry: SummaryInput): string {
  const sentence =
    entry.entityType === "board"
      ? boardSentence(entry)
      : entry.entityType === "board_column"
        ? columnSentence(entry)
        : entry.entityType === "tag"
          ? tagSentence(entry)
          : entry.entityType === "card"
            ? cardSentence(entry)
            : childSentence(entry);
  return entry.isUndo ? `Cofnięto: ${sentence.charAt(0).toLowerCase()}${sentence.slice(1)}` : sentence;
}

/** "4 utworzone karty, 3 zmienione, 2 przeniesione, 6 punktów listy". */
export function describeStatsPl(stats: ActivityStats): string {
  const parts = [
    stats.cardsCreated > 0 && n(stats.cardsCreated, ["utworzona karta", "utworzone karty", "utworzonych kart"]),
    stats.cardsChanged > 0 && n(stats.cardsChanged, ["zmieniona", "zmienione", "zmienionych"]),
    stats.cardsMoved > 0 && n(stats.cardsMoved, ["przeniesiona", "przeniesione", "przeniesionych"]),
    stats.checklistItemsAdded > 0 &&
      n(stats.checklistItemsAdded, ["dodany punkt listy", "dodane punkty listy", "dodanych punktów listy"]),
  ].filter((part): part is string => typeof part === "string");
  return parts.join(", ");
}
