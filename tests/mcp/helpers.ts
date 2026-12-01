import { randomUUID } from "node:crypto";

import { createMcpHandler } from "@modelcontextprotocol/server";
import { createClient } from "@supabase/supabase-js";

import { buildMcpServer } from "@/mcp/server";

import { createPasswordUser } from "../db/helpers";

/**
 * Helpers for MCP tool tests. Test users get a password and sign in normally
 * against the TEST project, so every tool call runs with a real access token and
 * row-level security applies exactly as in production. The token check in front
 * of /api/mcp (OAuth only, tested in tests/unit/mcp-token-rules.test.ts) is
 * skipped here: these tests call the MCP handler behind it directly.
 */

export type TestUser = { id: string; email: string; token: string };

const PASSWORD = `test-${randomUUID()}`; // made up per run, never reused

/** A confirmed user who can sign in with a password (and gets the starter boards). */
export async function createSignedInUser(): Promise<TestUser> {
  const email = `mcp-${randomUUID()}@example.test`;
  const id = await createPasswordUser(email, PASSWORD);

  // The test project's address and key (setup-env.ts put them here).
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: PASSWORD });
  if (error || !data.session) throw new Error(`test sign-in failed: ${error?.message ?? "no session"}`);
  return { id, email, token: data.session.access_token };
}

export type ToolOutcome = { ok: true; data: Record<string, unknown> } | { ok: false; error: string };

const handler = createMcpHandler(buildMcpServer);
let requestId = 1;

/** Calls one MCP tool as this user, through the real MCP handler. */
export async function callTool(user: TestUser, name: string, args: Record<string, unknown> = {}): Promise<ToolOutcome> {
  const request = new Request("http://localhost:3000/api/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: requestId++, method: "tools/call", params: { name, arguments: args } }),
  });
  const response = await handler.fetch(request, {
    authInfo: { token: user.token, clientId: "mcp-tests", scopes: [], expiresAt: Math.floor(Date.now() / 1000) + 3600 },
  });
  const message = parseMessage(await response.text(), response.headers.get("content-type") ?? "");

  if (message.error) return { ok: false, error: String(message.error.message ?? "error") };
  const result = message.result ?? {};
  if (result.isError) return { ok: false, error: result.content?.map((c) => c.text ?? "").join(" ") ?? "error" };
  return { ok: true, data: result.structuredContent ?? {} };
}

type RpcMessage = {
  result?: { isError?: boolean; content?: { text?: string }[]; structuredContent?: Record<string, unknown> };
  error?: { message?: string };
};

/** The handler answers with plain JSON or with a short event stream; both carry one JSON-RPC message. */
function parseMessage(body: string, contentType: string): RpcMessage {
  if (contentType.includes("text/event-stream")) {
    const data = body
      .split("\n")
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim())
      .filter((line) => line.startsWith("{"));
    const last = data.at(-1);
    if (!last) throw new Error(`no message in event stream: ${body.slice(0, 200)}`);
    return JSON.parse(last) as RpcMessage;
  }
  return JSON.parse(body) as RpcMessage;
}
