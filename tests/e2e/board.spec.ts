import { expect, test, type Page } from "@playwright/test";

/**
 * The main story, in a real browser, against the TEST project (made-up data):
 * log in -> create a card -> drag it to another column -> undo the drag ->
 * archive it -> restore it from the Archive.
 */

const TITLE = `E2E card ${Date.now()}`;

async function logIn(page: Page) {
  const email = process.env.E2E_EMAIL;
  const password = process.env.E2E_PASSWORD;
  if (!email || !password) throw new Error("global-setup did not create the test user");
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("link", { name: "Game" }).first()).toBeVisible();
}

const column = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const tile = (page: Page) => page.locator("article[data-card-id]").filter({ hasText: TITLE });

/** Drags with the mouse the way a person does: press, move a little, move over, release. */
async function dragTo(page: Page, from: ReturnType<typeof tile>, to: ReturnType<typeof column>) {
  const start = await from.boundingBox();
  const end = await to.boundingBox();
  if (!start || !end) throw new Error("nothing to drag");
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(start.x + start.width / 2 + 10, start.y + start.height / 2 + 10, { steps: 5 });
  await page.mouse.move(end.x + end.width / 2, end.y + 120, { steps: 20 });
  await page.mouse.up();
}

test("create, drag, undo, archive and restore a card", async ({ page }) => {
  await logIn(page);

  // The account lands on the dashboard, and every panel has a calm empty state.
  await expect(page.getByRole("heading", { name: "Dashboard", level: 1 })).toBeVisible();
  const panel = (name: string) => page.getByRole("region", { name, exact: true });
  await expect(panel("Deadlines")).toContainText("Nothing overdue and nothing due in the next 2 days.");
  await expect(panel("Boards")).toContainText("Game");
  await expect(panel("Recent activity")).toContainText("No changes yet.");
  await expect(panel("Overview")).toContainText("Nothing is blocked.");

  await page.getByRole("link", { name: "Game" }).first().click();
  await expect(page.getByRole("heading", { name: "Game", level: 1 })).toBeVisible();

  // Create a card in "Idea" through the new-card panel.
  await column(page, "Idea").getByRole("link", { name: "Add card" }).click();
  await page.getByRole("textbox", { name: "Title" }).fill(TITLE);
  await page.getByRole("button", { name: "Create card" }).click();
  await expect(page.getByRole("dialog", { name: "Card details" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(column(page, "Idea").locator("article").filter({ hasText: TITLE })).toBeVisible();

  // Drag it to "Done".
  await dragTo(page, tile(page), column(page, "Done"));
  await expect(column(page, "Done").locator("article").filter({ hasText: TITLE })).toBeVisible();

  // Undo the move from ITS toast (the "Card added" toast may still be on screen too): back in "Idea".
  const moveToast = page
    .locator("div")
    .filter({ hasText: /moved to Done\./ })
    .filter({ has: page.getByRole("button", { name: "Undo" }) })
    .last();
  await expect(moveToast).toBeVisible();
  await page.waitForLoadState("networkidle"); // the board has finished refreshing after the drop
  await moveToast.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Undone.")).toBeVisible();
  await expect(column(page, "Idea").locator("article").filter({ hasText: TITLE })).toBeVisible();

  // Archive it from the card's menu: it leaves the board.
  await page.getByRole("button", { name: `Options for card ${TITLE}` }).click();
  await page.getByRole("menuitem", { name: "Archive" }).click();
  await expect(tile(page)).toHaveCount(0);

  // Restore it from the Archive page: it is back in "Idea".
  await page.goto("/archive");
  await page.getByRole("button", { name: `Restore ${TITLE}` }).click();
  await expect(page.getByText("Card restored.")).toBeVisible();
  await page.getByRole("link", { name: "Game" }).first().click();
  await expect(column(page, "Idea").locator("article").filter({ hasText: TITLE })).toBeVisible();
});

test("move a column with the keyboard only", async ({ page }) => {
  await logIn(page);
  await page.getByRole("link", { name: "Game" }).first().click();
  await expect(page.getByRole("heading", { name: "Game", level: 1 })).toBeVisible();
  await page.waitForLoadState("networkidle");

  // One press of the right arrow must be enough to pass the next column.
  await page.getByRole("button", { name: "Reorder column Idea" }).focus();
  await page.keyboard.press("Space");
  await expect(page.getByText("Idea is at position 1 of 5.")).toBeAttached();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("Idea is at position 2 of 5.")).toBeAttached();
  await page.keyboard.press("Space");
  await expect(page.getByText("Column moved.")).toBeVisible();

  const grips = page.getByRole("button", { name: /^Reorder column/ });
  await expect(grips.nth(0)).toHaveAccessibleName("Reorder column To do");
  await expect(grips.nth(1)).toHaveAccessibleName("Reorder column Idea");
});
