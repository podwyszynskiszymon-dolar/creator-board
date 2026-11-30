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

const rl = createInterface({ input: process.stdin, output: process.stdout });
const email = (await rl.question("Email: ")).trim().toLowerCase();
rl.close();

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("That does not look like an email address.");
  process.exit(1);
}

const password = await askHidden("Password (at least 12 characters, hidden): ");
const repeated = await askHidden("Repeat password: ");

if (password.length < 12) {
  console.error("Password must be at least 12 characters.");
  process.exit(1);
}
if (password !== repeated) {
  console.error("Passwords do not match.");
  process.exit(1);
}

const admin = createClient(url, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { data, error } = await admin.auth.admin.createUser({
  email,
  password,
  email_confirm: true, // no confirmation email needed for this account
});

if (error) {
  console.error(`Could not create the user: ${error.message}`);
  process.exit(1);
}

console.log(`Created user ${data.user.id}. Starter boards were added automatically.`);
console.log("Now remove SUPABASE_SECRET_KEY from .env.local.");
