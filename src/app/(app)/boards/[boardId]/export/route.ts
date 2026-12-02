import type { NextRequest } from "next/server";

import { boardJson, boardMarkdown, parseExportFormat } from "@/lib/item-export";
import { idSchema } from "@/lib/schemas/boards";
import { getLocale } from "@/i18n/server";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { downloadResponse, notFoundResponse } from "@/server/export-response";
import { loadBoardExport } from "@/server/services/item-export";

/**
 * GET /boards/<id>/export?format=md|json: one board as a file. Signed-in users
 * only, and every query runs as them: only boards they own or that are shared
 * with them can be exported.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/boards/[boardId]/export">) {
  const user = await requireUser();
  const id = idSchema.safeParse((await ctx.params).boardId);
  if (!id.success) return notFoundResponse();
  const format = parseExportFormat(request.nextUrl.searchParams.get("format"));

  const db = await createSupabaseServerClient();
  const result = await loadBoardExport(db, id.data, { id: user.id, email: user.email });
  if (!result.ok) {
    // Ids and outcome only, never content (privacy rule).
    console.error("board export failed", { userId: user.id, boardId: id.data });
    return Response.json({ error: result.error }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
  if (!result.data) return notFoundResponse();

  const exportedAt = new Date().toISOString();
  const body =
    format === "json" ? JSON.stringify(boardJson(result.data, exportedAt), null, 2) : boardMarkdown(result.data, exportedAt, await getLocale());
  return downloadResponse(body, result.data.name, exportedAt, format);
}
