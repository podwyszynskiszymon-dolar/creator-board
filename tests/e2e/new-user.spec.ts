import { expect, test, type Locator, type Page } from "@playwright/test";

import { logIn } from "./support/login";

/**
 * A brand-new account tries everything once, in a real browser, against the
 * TEST project (made-up data). The written version of this walk, with the parts
 * a browser test cannot do (sharing with a second person, Claude through MCP),
 * is tests/e2e/NEW-USER-FLOW.md.
 *
 * Steps that need a migration the test project does not have yet are skipped
 * with the reason, instead of failing (global-setup reads the newest one).
 */

test.describe.configure({ mode: "serial" });

const MIGRATION_26 = "20261207100000"; // delete all archived
const MIGRATION_27 = "20261207110000"; // activity by person
const MIGRATION_28 = "20261207120000"; // no starter boards
const hasMigration = (version: string) => (process.env.E2E_DB_VERSION ?? "") >= version;

const BOARD = "Studio";
const CARD = "Boss fight";
const IDEAS = ["Idea Alpha", "Idea Beta", "Idea Gamma"] as const;

const logInNew = (page: Page) => logIn(page, process.env.E2E_NEW_EMAIL, process.env.E2E_NEW_PASSWORD);
const region = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
// Visible copies only: screen-reader announcements repeat some texts out of sight.
const toast = (page: Page, text: string | RegExp) => page.getByText(text).filter({ visible: true }).first();

/** Tomorrow as YYYY-MM-DD in this computer's time zone (the browser runs on the same computer). */
function tomorrow(): string {
  const day = new Date();
  day.setDate(day.getDate() + 1);
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
}

/** Drags with the mouse the way a person does: press, move a little, move over, release. */
async function dragTo(page: Page, from: Locator, to: Locator) {
  // Right after a page load the board may still be its loading skeleton.
  await expect(from).toBeVisible();
  await expect(to).toBeVisible();
  await from.scrollIntoViewIfNeeded();
  const start = await from.boundingBox();
  const end = await to.boundingBox();
  if (!start || !end) throw new Error("nothing to drag");
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(start.x + start.width / 2 + 10, start.y + start.height / 2 + 10, { steps: 5 });
  await page.mouse.move(end.x + end.width / 2, end.y + 120, { steps: 20 });
  await page.mouse.up();
}

/** Picks an option of one of the app's dropdowns (a button that opens a list). */
async function choose(page: Page, trigger: Locator, option: string) {
  await trigger.click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

test("a brand-new account starts with no boards, only New board", async ({ page }) => {
  test.skip(!hasMigration(MIGRATION_28), "push migration 28 to the test project first");
  await logInNew(page);
  const boards = region(page, "Boards");
  await expect(boards.getByRole("link", { name: /Start your first board/ })).toBeVisible();
  await expect(boards).toContainText("Start your first board");
  await expect(page.getByRole("navigation", { name: "Main" })).toContainText("No boards yet.");
  await expect(region(page, "Recent activity")).toContainText("No changes yet.");
});

test("first board, cards, views, card tools, inbox, dashboard, activity, archive, settings", async ({ page }) => {
  test.setTimeout(180_000);
  await logInNew(page);

  await test.step("create a board from the dashboard", async () => {
    await region(page, "Boards").getByRole("link", { name: /Start your first board/ }).click();
    await page.getByLabel("Name", { exact: true }).fill(BOARD);
    await page.getByRole("button", { name: "Create board" }).click();
    await expect(page.getByRole("heading", { name: BOARD, level: 1 })).toBeVisible();
  });
  const boardUrl = page.url();

  await test.step("add a tag in board settings", async () => {
    await page.goto(`${boardUrl}/settings`);
    await page.getByRole("textbox", { name: "New tag name" }).fill("combat");
    await page.getByRole("textbox", { name: "New tag name" }).press("Enter");
    await expect(toast(page, 'Tag "combat" added.')).toBeVisible();
    await page.goto(boardUrl);
  });

  await test.step("create a card and fill in its details", async () => {
    await region(page, "Idea").getByRole("link", { name: "Add card" }).click();
    await page.getByRole("textbox", { name: "Title" }).fill(CARD);
    await page.getByRole("button", { name: "Create card" }).click();
    const panel = page.getByRole("dialog", { name: "Card details" });
    await expect(panel).toBeVisible();

    await panel.getByRole("textbox", { name: "Description" }).fill("Phase two needs a new attack.");
    await panel.getByRole("textbox", { name: "Description" }).blur();
    await choose(page, panel.locator("#card-priority"), "High");
    await panel.locator("#card-due").fill(tomorrow());
    await panel.getByRole("button", { name: "combat" }).click();
    await expect(toast(page, 'Tag "combat" added.')).toBeVisible();
    await panel.getByRole("textbox", { name: "New checklist item" }).fill("Sketch the arena");
    await panel.getByRole("button", { name: "Add checklist item" }).click();
    await expect(panel.getByRole("checkbox", { name: "Done: Sketch the arena" })).toBeVisible();
    await page.keyboard.press("Escape");
  });

  const tile = page.locator("article[data-card-id]").filter({ hasText: CARD });
  await test.step("the tile shows the details; drag to Done and undo", async () => {
    await expect(region(page, "Idea").locator("article").filter({ hasText: CARD })).toContainText("combat");
    await dragTo(page, tile, region(page, "Done"));
    await expect(region(page, "Done").locator("article").filter({ hasText: CARD })).toBeVisible();
    const moveToast = page
      .locator("div")
      .filter({ hasText: /moved to Done\./ })
      .filter({ has: page.getByRole("button", { name: "Undo" }) })
      .last();
    await page.waitForLoadState("networkidle");
    await moveToast.getByRole("button", { name: "Undo" }).click();
    await expect(toast(page, "Undone.")).toBeVisible();
    await expect(region(page, "Idea").locator("article").filter({ hasText: CARD })).toBeVisible();
  });

  await test.step("list, table and timeline views", async () => {
    const views = page.getByRole("navigation", { name: "View" });
    for (const view of ["List", "Table", "Timeline"]) {
      await views.getByRole("link", { name: view }).click();
      await expect(page).toHaveURL(new RegExp(`view=${view.toLowerCase()}`));
      await expect(page.getByText(CARD).filter({ visible: true }).first()).toBeVisible();
    }
    await views.getByRole("link", { name: "Board" }).click();
  });

  await test.step("card panel: tabs, timer, duplicate", async () => {
    await tile.getByRole("link").first().click();
    const panel = page.getByRole("dialog", { name: "Card details" });
    await expect(panel).toBeVisible();
    for (const tab of ["Comments", "Activity", "Time", "Checklist"]) {
      await panel.getByRole("tab", { name: new RegExp(`^${tab}`) }).click();
      await expect(panel.getByRole("tab", { name: new RegExp(`^${tab}`) })).toHaveAttribute("aria-selected", "true");
    }
    await panel.getByRole("button", { name: "Start timer" }).click();
    await expect(toast(page, `Timer started on "${CARD}".`)).toBeVisible();
    await panel.getByRole("button", { name: "Stop timer" }).click();
    await expect(toast(page, "Timer stopped. It ran under a minute, so nothing was saved.")).toBeVisible();
    await panel.getByRole("button", { name: "More card actions: export, archive, delete" }).click();
    await page.getByRole("menuitem", { name: "Duplicate" }).click();
    await expect(toast(page, `"${CARD}" duplicated.`)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("article[data-card-id]").filter({ hasText: `${CARD} (copy)` })).toBeVisible();
  });

  await test.step("inbox: capture, move two at once to a column, process the last one", async () => {
    await page.goto("/inbox");
    const field = page.getByRole("textbox", { name: "New inbox card title" });
    for (const idea of IDEAS) {
      await field.fill(idea);
      await field.press("Enter");
      await expect(page.locator("li").filter({ hasText: idea }).first()).toBeVisible();
    }
    // force: the drawn box sits over the hidden real checkbox (a person clicks the box).
    await page.getByRole("checkbox", { name: `Select ${IDEAS[0]}` }).check({ force: true });
    await page.getByRole("checkbox", { name: `Select ${IDEAS[1]}` }).check({ force: true });
    await expect(page.getByText("2 selected")).toBeVisible();
    await page.getByRole("button", { name: "Move 2 selected ideas to a board" }).click();
    await page.getByRole("menuitem", { name: BOARD }).click();
    await page.getByRole("menuitem", { name: "To do" }).click();
    await expect(toast(page, /^2 moved to/)).toBeVisible();

    await page.getByRole("link", { name: "Process inbox" }).click();
    await expect(page.getByText("1 of 1")).toBeVisible();
    await page.getByRole("button", { name: /^Archive/ }).click();
    await expect(page.getByText("Inbox zero")).toBeVisible();

    await page.goto(boardUrl);
    await expect(region(page, "To do")).toContainText(IDEAS[0]);
    await expect(region(page, "To do")).toContainText(IDEAS[1]);
  });

  await test.step("dashboard: deadlines and charts", async () => {
    await page.goto("/");
    await expect(region(page, "Deadlines")).toContainText(CARD);
    const overview = region(page, "Overview");
    await expect(overview).toContainText("Done vs open");
    await expect(overview).toContainText("Due this week");
    await expect(overview).toContainText("Nothing is blocked.");
    await expect(region(page, "Recent activity")).not.toContainText("No changes yet.");
  });

  await test.step("a done card leaves Deadlines", async () => {
    const deadlines = region(page, "Deadlines");
    await expect(deadlines.getByText(CARD, { exact: true })).toBeVisible();
    await page.goto(boardUrl);
    // The original, not its "(copy)".
    const original = page.locator("article[data-card-id]").filter({ has: page.getByText(CARD, { exact: true }) });
    await dragTo(page, original, region(page, "Done"));
    await expect(region(page, "Done").getByText(CARD, { exact: true })).toBeVisible();
    // The message appears once the move is saved; leaving earlier would cancel it.
    await expect(toast(page, /moved to Done\./)).toBeVisible();
    await page.goto("/");
    await expect(deadlines.getByText(CARD, { exact: true })).toHaveCount(0);
  });

  await test.step("activity filters", async () => {
    await page.goto("/activity");
    const filters = page.getByRole("navigation", { name: "Show changes by" });
    await filters.getByRole("link", { name: "Yours" }).click();
    await expect(page.getByText(CARD).filter({ visible: true }).first()).toBeVisible();
    await filters.getByRole("link", { name: "Claude" }).click();
    await expect(page.getByText("Claude has not changed anything in this time.")).toBeVisible();
  });

  await test.step("archive: restore the processed idea", async () => {
    await page.goto("/archive?tab=cards");
    await page.getByRole("button", { name: `Restore ${IDEAS[2]}` }).click();
    await expect(toast(page, "Card restored.")).toBeVisible();
    await page.goto("/inbox");
    await expect(page.getByText(IDEAS[2]).filter({ visible: true }).first()).toBeVisible();
  });

  await test.step("settings: dark mode and Polish, then back", async () => {
    await page.goto("/settings/appearance");
    await page.getByText("Dark", { exact: true }).click();
    await page.getByText("Polski", { exact: true }).click();
    await page.getByRole("button", { name: "Save appearance" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("html")).toHaveAttribute("lang", "pl");

    await page.getByText("Jasny", { exact: true }).click();
    await page.getByText("English", { exact: true }).click();
    await page.getByRole("button", { name: /Zapisz/ }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });

  await test.step("the version label is shown", async () => {
    await expect(page.getByText(/kanbanOS v\d+\.\d+\.\d+/).first()).toBeVisible();
  });
});

test("archive Delete all, and the Others filter", async ({ page }) => {
  test.skip(!hasMigration(MIGRATION_27), "push migrations 26 and 27 to the test project first");
  expect(hasMigration(MIGRATION_26)).toBe(true);
  await logInNew(page);

  // Something to delete: archive the restored inbox idea again from the inbox.
  await page.goto("/inbox?process=1");
  await page.getByRole("button", { name: /^Archive/ }).click();
  await expect(page.getByText("Inbox zero")).toBeVisible();

  await page.goto("/archive?tab=cards");
  await page.getByRole("button", { name: "Delete all" }).click();
  await page.getByRole("button", { name: "Delete all forever" }).click();
  await expect(toast(page, /^Deleted .* permanently\.$/)).toBeVisible();
  await expect(page.getByText("No archived cards.")).toBeVisible();

  await page.goto("/activity");
  await page.getByRole("navigation", { name: "Show changes by" }).getByRole("link", { name: "Others" }).click();
  await expect(page.getByText("No one else has changed anything on your boards in this time.")).toBeVisible();
});
