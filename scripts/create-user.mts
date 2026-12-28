/**
 * Creates a login for the dev project (public sign-up is switched off).
 *
 *   npm run user:create
 *
 * Asks for an email and a password; the password is typed at a hidden prompt
 * and never printed or saved. Needs SUPABASE_SECRET_KEY in .env.local for this
 * one run (Dashboard -> Project Settings -> API Keys -> Secret keys). Remove the
 * key from .env.local afterwards; the app itself does not use it.
 */
import { createInterface } from "node:readline/promises";

import { createClient } from "@supabase/supabase-js";

process.loadEnvFile(".env.local");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;

if (!url || !secretKey) {
  console.error("Add SUPABASE_SECRET_KEY to .env.local first (see the comment at the top of this script).");
  process.exit(1);
}

/** Reads a line without showing what is typed (or pasted). */
function askHidden(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    if (!stdin.isTTY) {
      reject(new Error("Run this in a terminal."));
      return;
    }
    process.stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.setEncoding("utf8");
    stdin.resume();

    let value = "";
    const cleanup = () => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
    };
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n") {
          cleanup();
          process.stdout.write("\n");
          resolve(value);
          return;
        }
        if (ch === "\u0003") {
          // Ctrl+C
          cleanup();
          reject(new Error("Cancelled."));
          return;
        }
        if (ch === "\u007f" || ch === "\b") {
          value = value.slice(0, -1);
          continue;
        }
        value += ch;
      }
    };
    stdin.on("data", onData);
  });
}

/**
 * Returns an error message, or null on success. Errors set process.exitCode
 * instead of calling process.exit(): exiting abruptly right after using the
 * terminal's raw mode crashes Node on Windows (libuv assertion).
 */
async function main(apiUrl: string, apiSecretKey: string): Promise<string | null> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const email = (await rl.question("Email: ")).trim().toLowerCase();
  rl.close();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "That does not look like an email address.";

  const password = await askHidden("Password (at least 12 characters, hidden): ");
  const repeated = await askHidden("Repeat password: ");

  if (password.length < 12) return "Password must be at least 12 characters.";
  if (password !== repeated) return "Passwords do not match.";

  const admin = createClient(apiUrl, apiSecretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true, // no confirmation email needed for this account
  });

  if (error) {
    return error.message === "Invalid API key"
      ? "Invalid API key. Check that SUPABASE_SECRET_KEY comes from the same project as NEXT_PUBLIC_SUPABASE_URL."
      : `Could not create the user: ${error.message}`;
  }

  console.log(`Created user ${data.user.id}. They start with no boards and create their own from "New board".`);
  console.log("Now remove SUPABASE_SECRET_KEY from .env.local.");
  return null;
}

const problem = await main(url, secretKey).catch((e: unknown) => (e instanceof Error ? e.message : String(e)));
if (problem) {
  console.error(problem);
  process.exitCode = 1;
}
