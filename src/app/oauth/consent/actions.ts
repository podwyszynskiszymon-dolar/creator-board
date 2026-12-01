"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";

import { authorizationIdSchema } from "./authorization-id";

export type ConsentState = { error: string | null };

const decisionSchema = z.object({
  authorizationId: authorizationIdSchema,
  decision: z.enum(["approve", "deny"]),
});

/**
 * The user's answer on /oauth/consent. Supabase records it and gives back the
 * address to send the browser to: Claude's callback, with a one-time code
 * (approved) or an "access denied" error (denied).
 */
export async function decideConsent(_previous: ConsentState, formData: FormData): Promise<ConsentState> {
  await requireUser();
  const parsed = decisionSchema.safeParse({
    authorizationId: formData.get("authorizationId"),
    decision: formData.get("decision"),
  });
  if (!parsed.success)
    return {
      error: "This request is not valid. Start the connection from Claude again.",
    };

  const supabase = await createSupabaseServerClient();
  const { authorizationId, decision } = parsed.data;
  const { data, error } =
    decision === "approve"
      ? await supabase.auth.oauth.approveAuthorization(authorizationId)
      : await supabase.auth.oauth.denyAuthorization(authorizationId);
  if (error || !data) {
    console.warn("oauth consent failed", { decision, status: error?.status });
    return {
      error: "This request has expired or was already answered. Start the connection from Claude again.",
    };
  }

  // Supabase builds this from the client's registered callback; still, only web addresses are followed.
  const target = new URL(data.redirect_url);
  if (
    target.protocol !== "https:" &&
    !(target.protocol === "http:" && ["localhost", "127.0.0.1"].includes(target.hostname))
  ) {
    return { error: "This app's return address is not allowed." };
  }
  redirect(target.href);
}
