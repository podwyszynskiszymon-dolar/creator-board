import { getOAuthProtectedResourceMetadataUrl } from "@modelcontextprotocol/server";

import { publicEnv } from "@/lib/env";

import { expectedIssuer } from "./token-rules";

/** This MCP server's public address (from config, never from the request's Host header). */
export const MCP_SERVER_URL = new URL("/api/mcp", publicEnv.NEXT_PUBLIC_SITE_URL);

/** Where clients learn which sign-in server to use: /.well-known/oauth-protected-resource/api/mcp */
export const RESOURCE_METADATA_URL = getOAuthProtectedResourceMetadataUrl(MCP_SERVER_URL);

/** The sign-in (authorization) server: the Supabase project's OAuth 2.1 server. */
export const AUTHORIZATION_SERVER = expectedIssuer(publicEnv.NEXT_PUBLIC_SUPABASE_URL);
