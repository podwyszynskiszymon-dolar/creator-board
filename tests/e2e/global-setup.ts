import { randomUUID } from "node:crypto";

import { createPasswordUser, deleteUser, pool } from "../db/helpers";

/**
 * Before the browser tests: one made-up user in the TEST project, with a
 * password made up for this run. Its email and password reach the tests through
 * environment variables (the test workers start after this). Afterwards the user
 * and everything it owns are deleted.
 */
export default async function globalSetup() {
  const email = `e2e-${randomUUID()}@example.test`;
  const password = `e2e-${randomUUID()}`;
  const userId = await createPasswordUser(email, password);
  process.env.E2E_EMAIL = email;
  process.env.E2E_PASSWORD = password;
  process.env.E2E_USER_ID = userId;

  // A second made-up person, for the sharing test (sharing.spec.ts).
  const friendEmail = `e2e-friend-${randomUUID()}@example.test`;
  const friendPassword = `e2e-${randomUUID()}`;
  const friendId = await createPasswordUser(friendEmail, friendPassword);
  process.env.E2E_FRIEND_EMAIL = friendEmail;
  process.env.E2E_FRIEND_PASSWORD = friendPassword;

  return async () => {
    await deleteUser(userId);
    await deleteUser(friendId);
    await pool.end();
  };
}
