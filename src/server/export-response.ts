import "server-only";

import { exportFileName, type ExportFormat } from "@/lib/item-export";

/**
 * A file download: "attachment" makes the browser save it instead of showing
 * it, and "no-store" keeps personal data out of every cache along the way.
 */
export function downloadResponse(body: string, title: string, exportedAt: string, format: ExportFormat): Response {
  return new Response(body, {
    headers: {
      "Content-Type": format === "json" ? "application/json; charset=utf-8" : "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${exportFileName(title, exportedAt, format)}"`,
      "Cache-Control": "no-store",
      // The file is data, never a page: stop browsers from guessing another type.
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/** Same message for "missing" and "not yours", so nothing leaks about other people's boards. */
export function notFoundResponse(): Response {
  return Response.json({ error: "Not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
}
