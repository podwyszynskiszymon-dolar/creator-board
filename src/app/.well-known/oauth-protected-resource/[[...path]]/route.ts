import { AUTHORIZATION_SERVER, MCP_SERVER_URL } from "@/mcp/urls";

/**
 * OAuth Protected Resource Metadata (RFC 9728): tells an MCP client which
 * sign-in server issues tokens for /api/mcp. Served at
 * /.well-known/oauth-protected-resource/api/mcp (the address in our 401
 * challenge) and, for clients that only try the root, at
 * /.well-known/oauth-protected-resource. Public by design: it holds no secrets.
 */
export function GET() {
  return Response.json(
    {
      resource: MCP_SERVER_URL.href,
      authorization_servers: [AUTHORIZATION_SERVER],
      bearer_methods_supported: ["header"],
      resource_name: "Creator Board",
    },
    {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, max-age=3600",
      },
    },
  );
}
