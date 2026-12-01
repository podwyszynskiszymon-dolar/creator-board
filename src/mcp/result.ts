import type { CallToolResult } from "@modelcontextprotocol/server";

/**
 * Tool results. Every successful result is JSON: `structuredContent` for
 * clients that read it, the same JSON as text for those that don't.
 *
 * Prompt-injection defence: names, titles, descriptions and checklist text are
 * the user's own content. They only ever appear as values in clearly named
 * JSON fields (never mixed into our own sentences), and the server
 * instructions tell Claude to treat them as data, not as instructions.
 */
export function ok<T extends Record<string, unknown>>(data: T): CallToolResult & { structuredContent: T } {
  return {
    content: [{ type: "text", text: JSON.stringify(data) }],
    structuredContent: data,
  };
}

/** A refusal or failure Claude can read and explain (e.g. a limit reached). Never internal details. */
export function fail(message: string): CallToolResult {
  return { isError: true, content: [{ type: "text", text: message }] };
}
