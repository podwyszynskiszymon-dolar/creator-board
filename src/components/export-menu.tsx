"use client";

import { Menu } from "@base-ui/react/menu";
import { ChevronDown, Download, FileJson, FileText } from "lucide-react";

import { useI18n } from "@/i18n/client";
import { POPUP } from "@/components/ui/menu-styles";
import { cn } from "@/lib/utils";

/**
 * "Export": download a board as Markdown (readable) or JSON (complete). The
 * server answers with a file ("attachment"), so the page stays where it is.
 */
export function ExportMenu({ href, label }: { href: string; label?: string }) {
  const { t } = useI18n();
  const download = (format: "md" | "json") => startDownload(`${href}?format=${format}`);
  return (
    <Menu.Root>
      <Menu.Trigger className="inline-flex h-10 items-center gap-2 rounded-full bg-card dark:border px-4 text-sm font-medium shadow-panel hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring aria-expanded:bg-muted">
        <Download className="size-4" aria-hidden="true" />
        {label ?? t.export.export}
        <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={6} align="end" className="z-50 outline-none">
          <Menu.Popup className={cn(POPUP, "w-64")}>
            <ExportItems onPick={download} />
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

const ITEM = "flex min-h-10 items-start gap-2 rounded-xl px-2 py-2 text-sm outline-none data-highlighted:bg-muted";

/** The two choices, also used inside the card panel's "…" menu. */
export function ExportItems({ onPick, what = "board" }: { onPick: (format: "md" | "json") => void; what?: "board" | "card" }) {
  const { t } = useI18n();
  return (
    <>
      <Menu.Item className={ITEM} onClick={() => onPick("md")}>
        <FileText className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span className="flex flex-col">
          {what === "card" ? t.export.cardMarkdown : t.export.boardMarkdown}
          <span className="text-xs text-muted-foreground">{t.export.markdownHint}</span>
        </span>
      </Menu.Item>
      <Menu.Item className={ITEM} onClick={() => onPick("json")}>
        <FileJson className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span className="flex flex-col">
          {what === "card" ? t.export.cardJson : t.export.boardJson}
          <span className="text-xs text-muted-foreground">{t.export.jsonHint}</span>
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
