import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { DICTIONARIES, translateMessage } from "@/i18n/dictionaries";
import { en } from "@/i18n/en";
import { localeFromAcceptLanguage, pickLocale, plural } from "@/i18n/locales";
import { pl } from "@/i18n/pl";
import { PL_MESSAGES } from "@/i18n/pl-messages";
import { dayLabel, describeStats, summarize, type SummaryInput } from "@/lib/activity";
import { boardMarkdown, type ExportedBoard } from "@/lib/item-export";

/** Every leaf of a dictionary as "path: kind", e.g. "board.weekOf: function/1". */
function shape(value: unknown, at = ""): string[] {
  if (typeof value === "function") return [`${at}: function/${value.length}`];
  if (typeof value === "string") return [`${at}: string`];
  if (Array.isArray(value)) return [`${at}: array/${value.length}`];
  if (value && typeof value === "object") {
    return Object.entries(value)
      .filter(([key]) => key !== "messages")
      .flatMap(([key, child]) => shape(child, at ? `${at}.${key}` : key));
  }
  return [`${at}: ${typeof value}`];
}

describe("dictionaries", () => {
  it("Polish has exactly the same keys as English, with the same kinds of values", () => {
    expect(shape(pl).sort()).toEqual(shape(en).sort());
  });

  it("has no empty texts", () => {
    for (const dictionary of Object.values(DICTIONARIES)) {
      for (const line of shape(dictionary)) expect(line).not.toMatch(/^: /);
    }
    const empty = (value: unknown): boolean =>
      typeof value === "string"
        ? value.trim() === ""
        : Array.isArray(value)
          ? value.some(empty)
          : value !== null && typeof value === "object" && Object.values(value).some(empty);
    expect(empty(en)).toBe(false);
    expect(empty({ ...pl, messages: undefined })).toBe(false);
  });

  it("every translated server message still exists in the code (so none silently stops matching)", () => {
    const sources: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.tsx?$/.test(entry.name) && !full.includes(`${path.sep}i18n${path.sep}`)) {
          sources.push(fs.readFileSync(full, "utf8"));
        }
      }
    };
    walk(path.resolve(__dirname, "../../src"));
    const code = sources.join("\n");
    // Messages that come from the database (migrations) rather than from src/.
    const migrations = fs
      .readdirSync(path.resolve(__dirname, "../../supabase/migrations"))
      .map((file) => fs.readFileSync(path.resolve(__dirname, "../../supabase/migrations", file), "utf8"))
      .join("\n");
    const missing = Object.keys(PL_MESSAGES).filter((message) => !code.includes(message) && !migrations.includes(message));
    expect(missing).toEqual([]);
  });

  it("translates known server messages and leaves unknown ones as they are", () => {
    expect(translateMessage("Comment added.", "pl")).toBe("Dodano komentarz.");
    expect(translateMessage("Comment added.", "en")).toBe("Comment added.");
    expect(translateMessage("Something new", "pl")).toBe("Something new");
  });
});

describe("choosing the language", () => {
  it("follows the browser: Polish only when Polish comes first among the supported ones", () => {
    expect(localeFromAcceptLanguage("pl-PL,pl;q=0.9,en;q=0.8")).toBe("pl");
    expect(localeFromAcceptLanguage("en-US,en;q=0.9,pl;q=0.8")).toBe("en");
    expect(localeFromAcceptLanguage("de-DE,pl;q=0.7,en;q=0.5")).toBe("pl");
    expect(localeFromAcceptLanguage("en;q=0.5,pl;q=0.9")).toBe("pl");
    expect(localeFromAcceptLanguage("de,fr")).toBe("en");
    expect(localeFromAcceptLanguage("pl;q=0")).toBe("en");
    expect(localeFromAcceptLanguage("")).toBe("en");
    expect(localeFromAcceptLanguage(null)).toBe("en");
  });

  it("lets the Settings choice (cookie) win over the browser, ignoring unknown values", () => {
    expect(pickLocale("en", "pl-PL")).toBe("en");
    expect(pickLocale("pl", "en-US")).toBe("pl");
    expect(pickLocale(undefined, "pl-PL")).toBe("pl");
    expect(pickLocale("xx", "pl-PL")).toBe("pl");
    expect(pickLocale("browser", "en-US")).toBe("en");
  });
});

describe("Polish plurals", () => {
  const forms = ["karta", "karty", "kart"] as const;

  it("uses the three forms", () => {
    expect([0, 1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 102, 112].map((count) => plural(count, forms))).toEqual([
      "kart",
      "karta",
      "karty",
      "karty",
      "kart",
      "kart",
      "kart",
      "kart",
      "kart",
      "karty",
      "kart",
      "karty",
      "kart",
    ]);
  });

  it("counts cards and columns in both languages", () => {
    expect(en.plural.cards(1)).toBe("1 card");
    expect(en.plural.cards(3)).toBe("3 cards");
    expect(pl.plural.cards(1)).toBe("1 karta");
    expect(pl.plural.cards(3)).toBe("3 karty");
    expect(pl.plural.cards(5)).toBe("5 kart");
    expect(pl.plural.columns(22)).toBe("22 kolumny");
  });
});

/** A plain change; each test overrides only what matters. Made-up data only. */
function change(overrides: Partial<SummaryInput>): SummaryInput {
  return {
    entityType: "card",
    action: "update",
    changedFields: [],
    before: null,
    after: null,
    rowCount: 1,
    isUndo: false,
    cardTitle: null,
    tagName: null,
    fromColumn: null,
    toColumn: null,
    toBoard: null,
    ...overrides,
  };
}

describe("Activity in Polish", () => {
  it("writes changes as impersonal sentences with Polish quotes", () => {
    const card = { title: "Walka z bossem", board_id: "b1" };
    expect(summarize(change({ action: "insert", after: card, toColumn: "Pomysły" }), "pl")).toBe(
      "Dodano kartę „Walka z bossem” do kolumny „Pomysły”",
    );
    expect(
      summarize(change({ changedFields: ["column_id"], before: card, after: card, fromColumn: "Do zrobienia", toColumn: "Gotowe" }), "pl"),
    ).toBe("Przeniesiono kartę „Walka z bossem” z „Do zrobienia” do „Gotowe”");
    expect(summarize(change({ action: "insert", after: { title: "Szybki pomysł", board_id: null } }), "pl")).toBe(
      "Dodano kartę „Szybki pomysł” do skrzynki",
    );
  });

  it("marks undos and lowercases the sentence after the prefix", () => {
    expect(summarize(change({ action: "insert", after: { title: "Mapa", board_id: "b1" }, isUndo: true }), "pl")).toBe(
      "Cofnięto: dodano kartę „Mapa”",
    );
  });

  it("names days and counts in Polish", () => {
    expect(dayLabel("2026-12-02", "2026-12-02", "pl")).toBe("Dziś");
    expect(dayLabel("2026-12-01", "2026-12-02", "pl")).toBe("Wczoraj");
    expect(
      describeStats({ changes: 11, cardsCreated: 1, cardsChanged: 3, cardsMoved: 5, checklistItemsAdded: 2 }, "pl"),
    ).toBe("1 utworzona karta, 3 zmienione, 5 przeniesionych, 2 dodane punkty listy");
  });
});

describe("Markdown export in Polish", () => {
  it("uses Polish labels, but keeps the board's own content as it is", () => {
    const board: ExportedBoard = {
      name: "Gra",
      key: "GRA",
      tags: [],
      people: [
        { name: "Ola", role: "owner" },
        { name: "Jan", role: "editor" },
      ],
      columns: [{ name: "Gotowe", cards: [] }],
    };
    const md = boardMarkdown(board, "2026-12-02T12:00:00Z", "pl");
    expect(md).toContain("Wyeksportowano z kanbanOS dnia 2 gru 2026.");
    expect(md).toContain("Osoby: Ola (właściciel), Jan (edytujący)");
    expect(md).toContain("## Gotowe (0)\n\n_Brak kart._");
  });
});
