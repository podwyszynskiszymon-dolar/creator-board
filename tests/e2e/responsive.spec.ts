import { expect, test, type Page } from "@playwright/test";

import { logIn } from "./support/login";
import { findOverflow } from "./support/overflow";

/**
 * Nothing sticks out at any screen size: every main page is opened at five
 * widths (small phone to desktop), in English and in Polish (longer words), and
 * a small in-page check lists anything wider than the screen or cut off by its
 * box. A long card title makes sure long text wraps or truncates.
 */

const WIDTHS = [320, 375, 768, 1024, 1280];
const LONG_TITLE = `Responsive check ${Date.now()} with a deliberately long title that must wrap or truncate nicely`;

/** Adds the long-title card to the inbox once and returns the board pages and the card's address. */
async function prepare(page: Page): Promise<string[]> {
  await page.goto("/inbox");
  await page.getByRole("textbox", { name: "New inbox card title" }).fill(LONG_TITLE);
  await page.keyboard.press("Enter");
  const cardLink = page.locator('a[href*="card="]').filter({ hasText: LONG_TITLE }).first();
  await expect(cardLink).toBeVisible();
  const cardHref = await cardLink.getAttribute("href");

  await page.goto("/");
  await page.getByRole("link", { name: "Game" }).first().click();
  await expect(page.getByRole("heading", { name: "Game", level: 1 })).toBeVisible();
  const board = new URL(page.url()).pathname;

  return [
    "/",
    "/inbox",
    "/inbox?process=1",
    ...(cardHref ? [cardHref] : []),
    board,
    `${board}?view=list`,
    `${board}?view=table`,
    `${board}?view=timeline`,
    `${board}?new=1`,
    `${board}/settings`,
    "/boards/new",
    "/activity",
    "/archive?tab=cards",
    "/archive?tab=boards",
    "/settings/account",
    "/settings/appearance",
    "/settings/security",
    "/settings/data",
  ];
}

test("no page overflows its screen, in English or Polish", async ({ page, context }) => {
  test.setTimeout(240_000);
  await logIn(page, process.env.E2E_EMAIL, process.env.E2E_PASSWORD);
  const pages = await prepare(page);

  const problems: string[] = [];
  for (const language of ["en", "pl"]) {
    await context.addCookies([{ name: "cb_lang", value: language, url: page.url() }]);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      for (const path of pages) {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        // A page may still swap its address once (e.g. a panel tidying the URL): measure again then.
        const findings = await findOverflow(page).catch(async () => {
          await page.waitForLoadState("networkidle");
          return findOverflow(page);
        });
        for (const found of findings) {
          problems.push(`${language} ${width}px ${path}: ${found.kind} ${found.what}`);
        }
      }
    }
  }
  expect(problems, problems.join("\n")).toEqual([]);
});
