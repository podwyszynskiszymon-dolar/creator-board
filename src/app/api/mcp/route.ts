import { createMcpHandler, originValidationResponse, requireBearerAuth } from "@modelcontextprotocol/server";

import { tokenVerifier } from "@/mcp/auth";
import { buildMcpServer } from "@/mcp/server";
import { MCP_SERVER_URL, RESOURCE_METADATA_URL } from "@/mcp/urls";

/**
 * The MCP endpoint Claude talks to (Streamable HTTP, stateless: a fresh
 * server per request, see src/mcp/server.ts).
 *
 * Every request passes, in order:
 * 1. Origin check: a web page in someone's browser may not call this endpoint
 *    (Claude's servers send no Origin header).
 * 2. Token check (src/mcp/auth.ts). Without a valid token the answer is
 *    401 with a WWW-Authenticate header pointing to RESOURCE_METADATA_URL,
 *    which tells Claude where to sign in.
 */

/**
 * Safety net on Vercel: no MCP request may run longer than 30 seconds (tool
 * calls take well under 1 s). It cuts off any stream a client still tries to
 * hold open, so it cannot keep a function running (and billed) for minutes.
 */
export const maxDuration = 30;

const gate = requireBearerAuth({
  verifier: tokenVerifier,
  resourceMetadataUrl: RESOURCE_METADATA_URL,
});
const handler = createMcpHandler(buildMcpServer);

async function handle(request: Request): Promise<Response> {
  const badOrigin = originValidationResponse(request, [MCP_SERVER_URL.hostname]);
  if (badOrigin) return badOrigin;

  const auth = await gate(request);
  if (auth instanceof Response) return auth;
  return handler.fetch(request, { authInfo: auth });
}

export { handle as GET, handle as POST, handle as DELETE };
