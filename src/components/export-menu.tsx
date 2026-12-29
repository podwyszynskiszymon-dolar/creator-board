"use client";

import { ChevronDown, Download, FileJson, FileText } from "lucide-react";

import { useI18n } from "@/i18n/client";
import { buttonClass } from "@/components/ui/button";
import * as Menu from "@/components/ui/menu";

/**
 * "Export": download a board as Markdown (readable) or JSON (complete). The
 * server answers with a file ("attachment"), so the page stays where it is.
 */
export function ExportMenu({ href, label }: { href: string; label?: string }) {
  const { t } = useI18n();
  const download = (format: "md" | "json") => startDownload(`${href}?format=${format}`);
  return (
    <Menu.Root>
      <Menu.Trigger className={buttonClass({ variant: "ghost", className: "hover:bg-foreground/6 max-sm:px-3" })}>
        <Download className="size-4" aria-hidden="true" />
        {/* Phones: icon only, so the board's name keeps its room. */}
        <span className="max-sm:sr-only">{label ?? t.export.export}</span>
        <ChevronDown className="size-3.5 max-sm:hidden" aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Content align="end" className="w-64">
        <ExportItems onPick={download} />
      </Menu.Content>
    </Menu.Root>
  );
}

/** The two choices, also used inside the card panel's "…" menu. */
export function ExportItems({ onPick, what = "board" }: { onPick: (format: "md" | "json") => void; what?: "board" | "card" }) {
  const { t } = useI18n();
  return (
    <>
      <Menu.Item className="items-start py-2" onClick={() => onPick("md")}>
        <FileText className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span className="flex flex-col">
          {what === "card" ? t.export.cardMarkdown : t.export.boardMarkdown}
          <span className="text-xs font-normal text-muted-foreground">{t.export.markdownHint}</span>
        </span>
      </Menu.Item>
      <Menu.Item className="items-start py-2" onClick={() => onPick("json")}>
        <FileJson className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span className="flex flex-col">
          {what === "card" ? t.export.cardJson : t.export.boardJson}
          <span className="text-xs font-normal text-muted-foreground">{t.export.jsonHint}</span>
        </span>
      </Menu.Item>
    </>
  );
}

/**
 * Starts a file download from our own server: a temporary link with
 * "download" is clicked. (Not a page change: the server answers with a file.)
 */
export function startDownload(url: string) {
  const link = document.createElement("a");
  link.href = url;
  link.download = "";
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
}
