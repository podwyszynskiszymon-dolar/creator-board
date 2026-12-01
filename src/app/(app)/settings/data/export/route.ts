import { exportFileName } from "@/lib/export-data";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { exportUserData } from "@/server/services/export";

/**
 * GET /settings/data/export: "Download my data" as a JSON file.
 * Signed-in users only (requireUser sends anyone else to the login page), and
 * every query runs as that user, so the file can only hold their own data.
 */
export async function GET() {
  const user = await requireUser();
  const db = await createSupabaseServerClient();
  const result = await exportUserData(db, user.email);

  if (!result.ok) {
    // Ids and outcome only, never content or the email (privacy rule).
    console.error("data export failed", { userId: user.id });
    return Response.json({ error: result.error }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }

  return new Response(JSON.stringify(result.data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      // "attachment" makes the browser save it as a file instead of showing it.
      "Content-Disposition": `attachment; filename="${exportFileName(result.data.exportedAt)}"`,
      // Personal data: never kept in any cache along the way.
      "Cache-Control": "no-store",
    },
  });
}
