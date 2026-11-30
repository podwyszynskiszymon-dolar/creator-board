"use server";

import { redirect } from "next/navigation";

import { createSupabaseServerClient } from "@/server/db/server-client";

/** Signs out this browser only (other devices stay signed in). */
export async function logout(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
