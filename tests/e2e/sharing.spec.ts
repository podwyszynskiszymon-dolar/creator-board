import { expect, test, type Browser, type Page } from "@playwright/test";

/**
 * Sharing, in a real browser, against the TEST project (made-up people):
 * the owner invites a friend as viewer from the Share dialog; the friend logs
 * in, finds the invitation on the Dashboard, joins, and sees the board
 * read-only (no Add card, no card menus).
 */

async function logIn(browser: Browser, email: string, password: string): Promise<Page> {
  // A fresh browser context = a separate person (own cookies).
  const page = await (await browser.newContext()).newPage();
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard", level: 1 })).toBeVisible();
  return page;
}

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`global-setup did not set ${name}`);
  return value;
}

test("invite a viewer, who joins from the Dashboard and sees the board read-only", async ({ browser }) => {
  const owner = await logIn(browser, env("E2E_EMAIL"), env("E2E_PASSWORD"));
  await owner.getByRole("link", { name: "Video" }).first().click();
  await expect(owner.getByRole("heading", { name: "Video", level: 1 })).toBeVisible();

  await owner.getByRole("button", { name: "Share" }).click();
  const dialog = owner.getByRole("dialog");
  await dialog.getByLabel("Email address").fill(env("E2E_FRIEND_EMAIL"));
  await dialog.getByRole("combobox", { name: "What they can do" }).click();
  await owner.getByRole("option", { name: "Can view" }).click();
  await dialog.getByRole("button", { name: "Invite" }).click();
  // The friend already has an account: they find the invitation on their Dashboard (no sign-up link needed).
  await expect(dialog.getByText("Invitation saved.")).toBeVisible();
  await expect(dialog.getByText(env("E2E_FRIEND_EMAIL")).first()).toBeVisible();

  const friend = await logIn(browser, env("E2E_FRIEND_EMAIL"), env("E2E_FRIEND_PASSWORD"));
  const invitations = friend.getByRole("region", { name: "Invitations" });
  await expect(invitations).toContainText("Video");
  await invitations.getByRole("button", { name: "Join board" }).click();
  await expect(friend.getByRole("heading", { name: "Video", level: 1 })).toBeVisible();
  await expect(friend.getByText("shared with you (view only)")).toBeVisible();
  await expect(friend.getByRole("link", { name: "Add card" })).toHaveCount(0);
  await expect(friend.getByRole("link", { name: "Board settings" })).toHaveCount(0);

  // Back with the owner: the friend is now on the board.
  await owner.reload();
  await owner.getByRole("button", { name: "Share" }).click();
  await expect(owner.getByRole("dialog").getByText("Can view")).toBeVisible();

  // Sharing makes the friend's profile readable too: the owner must still see their own name and
  // be able to download their data.
  await owner.goto("/settings/account");
  await owner.getByLabel("Full name").fill("Olive Owner");
  await owner.getByRole("button", { name: "Save name" }).click();
  await expect(owner.getByRole("complementary").getByText("Olive Owner")).toBeVisible();
  const download = await owner.request.get("/settings/data/export");
  expect(download.status()).toBe(200);
});
