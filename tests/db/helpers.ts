import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

import pg from "pg";

/**
 * Helpers for database tests. They connect straight to the TEST project's
 * Postgres and run each step the way Supabase runs an API request:
 * inside one transaction, as the "authenticated" role, with the user's
 * token claims set. So row-level security, triggers and limits behave exactly
 * as they do for the real app.
 */

// The real development project. Tests must never touch it.
const DEV_PROJECT_REF = "hokipmljmdxyeuzxxaia";

function testDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL;
  const ref = process.env.TEST_PROJECT_REF;
  if (!url || !ref) {
    throw new Error("TEST_DATABASE_URL and TEST_PROJECT_REF must be set in .env.test.local (see .env.test.example).");
  }
  if (ref === DEV_PROJECT_REF || url.includes(DEV_PROJECT_REF)) {
    throw new Error("Refusing to run: the test settings point at the real development project.");
  }
  if (!url.includes(ref)) {
    throw new Error("TEST_DATABASE_URL does not belong to TEST_PROJECT_REF.");
  }
  return url;
}

// Encrypted connection that checks the server really is Supabase, using the
// project's CA certificate (Dashboard -> Database -> SSL configuration).
function sslOptions(): { ca: string } {
  const caPath = process.env.TEST_DATABASE_CA_PATH;
  if (!caPath) {
    throw new Error("TEST_DATABASE_CA_PATH must point to the test project's SSL certificate (see .env.test.example).");
  }
  return { ca: readFileSync(caPath, "utf8") };
}

export const pool = new pg.Pool({
  connectionString: testDatabaseUrl(),
  max: 4,
  ssl: sslOptions(),
});

export type Db = pg.PoolClient;

/** Runs `fn` as the database owner (bypasses RLS). Only for setup and checks. */
export async function asAdmin<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const db = await pool.connect();
  try {
    return await fn(db);
  } finally {
    db.release();
  }
}

/** The email address of a user made by createUser(). */
export function testEmail(userId: string): string {
  return `test-${userId}@example.test`;
}

/**
 * Test fixture: the Game, Video and Music boards (5 columns each) that new
 * accounts used to get from the sign-up trigger before migration 28. Most tests
 * are written around them, so test users still get them, made exactly like the
 * old trigger did (not logged as activity, positions 1000-3000).
 */
async function seedStarterBoards(db: Db, userId: string): Promise<void> {
  await db.query("begin");
  try {
    await db.query("select set_config('app.skip_activity', 'on', true)");
    // A database without migration 28 still makes them in the sign-up trigger: never twice.
    await db.query(
      `with boards as (
         insert into public.boards (user_id, name, color, icon, position)
         select $1::uuid, s.name, s.color::public.palette_color, s.icon, s.position
           from (values ('Game', 'violet', 'gamepad-2', 1000),
                        ('Video', 'red', 'clapperboard', 2000),
                        ('Music', 'teal', 'music', 3000)) as s(name, color, icon, position)
          where not exists (select 1 from public.boards where user_id = $1::uuid)
         returning id)
       insert into public.board_columns (user_id, board_id, name, position)
       select $1, b.id, c.name, c.ord * 1000
         from boards b,
              unnest(array['Idea', 'To do', 'In progress', 'Review', 'Done']) with ordinality as c(name, ord)`,
      [userId],
    );
    await db.query("commit");
  } catch (error) {
    await db.query("rollback");
    throw error;
  }
}

export type NewUserOptions = { starterBoards?: boolean };

/** Creates a confirmed test user, with the starter boards unless told otherwise. */
export async function createUser(options: NewUserOptions = {}): Promise<string> {
  const id = randomUUID();
  await asAdmin(async (db) => {
    await db.query(
      `insert into auth.users
         (id, instance_id, aud, role, email, encrypted_password,
          email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
       values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
               $2, '', now(), now(), now(), '{}', '{}')`,
      [id, testEmail(id)],
    );
    if (options.starterBoards !== false) await seedStarterBoards(db, id);
  });
  return id;
}

/**
 * A confirmed user who can sign in with email + password (MCP and browser
 * tests), with the starter boards unless told otherwise. Returns the user id.
 */
export async function createPasswordUser(email: string, password: string, options: NewUserOptions = {}): Promise<string> {
  const id = randomUUID();
  await asAdmin(async (db) => {
    // Supabase Auth expects these token fields to be empty text, not missing.
    await db.query(
      `insert into auth.users
         (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
          created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
          confirmation_token, recovery_token, email_change_token_new, email_change)
       values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2,
               extensions.crypt($3, extensions.gen_salt('bf')), now(), now(), now(),
               '{"provider":"email","providers":["email"]}', '{}', '', '', '', '')`,
      [id, email, password],
    );
    // Password sign-in also needs the matching "email" identity.
    await db.query(
      `insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
       values ($1::text, $1::uuid, jsonb_build_object('sub', $1::text, 'email', $2::text, 'email_verified', true), 'email', now(), now())`,
      [id, email],
    );
    if (options.starterBoards !== false) await seedStarterBoards(db, id);
  });
  return id;
}

/** Deletes a test user; every row they own goes with them (cascades). */
export async function deleteUser(id: string): Promise<void> {
  await asAdmin((db) => db.query("delete from auth.users where id = $1", [id]));
}

export type Actor = "user" | "claude";

/**
 * Runs `fn` as the given user in ONE transaction (like one API request).
 * actor "claude" adds a client_id claim, like a token from the MCP sign-in.
 * Commits on success; rolls back and rethrows on error.
 */
export async function asUser<T>(
  userId: string,
  fn: (db: Db) => Promise<T>,
  actor: Actor = "user",
): Promise<T> {
  const db = await pool.connect();
  try {
    await db.query("begin");
    // email: the address createUser() gives every test user (invitations are matched on it).
    const claims: Record<string, string> = {
      sub: userId,
      role: "authenticated",
      aud: "authenticated",
      email: testEmail(userId),
    };
    if (actor === "claude") claims.client_id = "test-claude-client";
    await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
    await db.query("set local role authenticated");
    const result = await fn(db);
    await db.query("commit");
    return result;
  } catch (error) {
    await db.query("rollback");
    throw error;
  } finally {
    db.release();
  }
}

/** Same as asUser, but returns the transaction id so tests can undo it. */
export async function asUserTx(
  userId: string,
  fn: (db: Db) => Promise<unknown>,
  actor: Actor = "user",
): Promise<string> {
  return asUser(
    userId,
    async (db) => {
      await fn(db);
      const { rows } = await db.query<{ tx: string }>("select txid_current()::text as tx");
      return rows[0]!.tx; // txid_current() always returns exactly one row
    },
    actor,
  );
}

/** Reads one value with a typed result. */
export async function one<T>(db: Db, sql: string, params: unknown[] = []): Promise<T> {
  const { rows } = await db.query(sql, params);
  if (rows.length !== 1) throw new Error(`Expected 1 row, got ${rows.length}: ${sql}`);
  return rows[0] as T;
}

/** Returns a starter board of a test user (default "Game") and its columns in order. */
export async function starterBoard(userId: string, name = "Game") {
  return asAdmin(async (db) => {
    const board = await one<{ id: string }>(db, "select id from public.boards where user_id = $1 and name = $2", [
      userId,
      name,
    ]);
    const { rows: columns } = await db.query<{ id: string; name: string }>(
      "select id, name from public.board_columns where board_id = $1 order by position",
      [board.id],
    );
    return { boardId: board.id, columns };
  });
}
