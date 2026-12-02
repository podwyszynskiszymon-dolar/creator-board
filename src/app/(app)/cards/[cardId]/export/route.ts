import type { NextRequest } from "next/server";

import { cardJson, cardMarkdown, parseExportFormat } from "@/lib/item-export";
import { idSchema } from "@/lib/schemas/boards";
import { getI18n } from "@/i18n/server";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { downloadResponse, notFoundResponse } from "@/server/export-response";
import { loadCardExport } from "@/server/services/item-export";

/**
 * GET /cards/<id>/export?format=md|json: one card as a file. Signed-in users
 * only, and every query runs as them (row-level security decides).
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/cards/[cardId]/export">) {
  const user = await requireUser();
  const id = idSchema.safeParse((await ctx.params).cardId);
  if (!id.success) return notFoundResponse();
  const format = parseExportFormat(request.nextUrl.searchParams.get("format"));

  const db = await createSupabaseServerClient();
  const result = await loadCardExport(db, id.data, { id: user.id, email: user.email });
  if (!result.ok) {
    console.error("card export failed", { userId: user.id, cardId: id.data });
    return Response.json({ error: result.error }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
  if (!result.data) return notFoundResponse();

  const exportedAt = new Date().toISOString();
  const { card, boardName } = result.data;
  const { t, locale } = await getI18n();
  const body =
    format === "json"
      ? JSON.stringify(cardJson(card, boardName, exportedAt), null, 2)
      : `${boardName ? `_${t.markdown.board(boardName)}_\n\n` : ""}${cardMarkdown(card, 1, locale)}`;
  return downloadResponse(body, card.title, exportedAt, format);
}
