import { mkdirSync, writeFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { seedDemo } from "./demo-data";
import { installDemoOverlay } from "./demo-overlay";

/**
 * Records the raw demo video (made-up data, TEST project). The finished, edited
 * video is made by scripts/make-demo-video.ts, which runs this and then cuts the
 * scenes together with ffmpeg using the scene marks written here.
 */

declare global {
  interface Window {
    demo: {
      caption(text: string | null): void;
      title(on: boolean, heading?: string, subheading?: string): void;
      end(on: boolean, heading?: string, subheading?: string, footer?: string): void;
      zoom(scale: number, originX?: number, originY?: number): void;
    };
  }
}

const OUT = "test-results/demo";
const SIZE = { width: 1280, height: 720 };

test.setTimeout(240_000);

test("demo video", async ({ browser, baseURL }) => {
  const userId = process.env.E2E_USER_ID;
  const email = process.env.E2E_EMAIL;
  const password = process.env.E2E_PASSWORD;
  if (!userId || !email || !password) throw new Error("global-setup did not create the test user");
  const { boardId } = await seedDemo(userId);
  const board = `/boards/${boardId}`;
  const list = `${board}?view=table&sort=due&dir=asc`;

  // 1. Log in and visit every page once in a browser that is NOT recorded, so the
  //    video has no login screen and no first-visit compile pauses.
  const warm = await browser.newContext({ baseURL, viewport: SIZE, colorScheme: "dark" });
  const warmPage = await warm.newPage();
  await warmPage.goto("/login");
  await warmPage.getByLabel("Email").fill(email);
  await warmPage.getByLabel("Password", { exact: true }).fill(password);
  await warmPage.getByRole("button", { name: "Log in" }).click();
  await expect(warmPage.getByRole("link", { name: "Indie Game" }).first()).toBeVisible();
  for (const path of [board, list, "/activity?who=claude"]) {
    await warmPage.goto(path);
    await warmPage.waitForLoadState("networkidle");
  }
  const storageState = await warm.storageState();
  await warm.close();

  // 2. The recorded browser: signed in, dark theme, the effects layer injected.
  const recording = await browser.newContext({
    baseURL,
    storageState,
    viewport: SIZE,
    colorScheme: "dark",
    bypassCSP: true, // the effects layer is injected by Playwright, not by the app
    recordVideo: { dir: `${OUT}/raw`, size: SIZE },
  });
  await recording.addInitScript(installDemoOverlay);
  const page = await recording.newPage();
  const start = Date.now();
  const marks: Record<string, number> = {};
  const mark = (name: string) => (marks[name] = (Date.now() - start) / 1000);
  const wait = (ms: number) => page.waitForTimeout(ms);
  const caption = (text: string | null) => page.evaluate((t) => window.demo.caption(t), text);
  const zoom = (scale: number, x = 0.5, y = 0.5) =>
    page.evaluate(([s, ox, oy]) => window.demo.zoom(s, ox, oy), [scale, x, y] as const);
  const glideTo = async (target: ReturnType<Page["locator"]>, steps = 25) => {
    const box = await target.boundingBox();
    if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps });
  };

  await page.goto(board);
  await page.waitForLoadState("networkidle");
  await page.mouse.move(640, 560);

  // Title card.
  await page.evaluate(() => window.demo.title(true, "Creator Board", "A kanban board Claude can work on"));
  await wait(450);
  mark("title:start");
  await wait(1500);
  mark("title:end");
  await page.evaluate(() => window.demo.title(false));
  await wait(500);

  // Scene 1: the board.
  mark("board:start");
  await caption("Boards, columns, tags and deadlines");
  await glideTo(page.locator("article").filter({ hasText: "Weather system" }), 30);
  await wait(500);
  await glideTo(page.locator("article").filter({ hasText: "Parry mechanic" }), 35);
  await wait(900);
  mark("board:end");

  // Scene 2: drag a card to another column.
  mark("drag:start");
  await caption("Drag cards between columns");
  const tile = page.locator("article").filter({ hasText: "Main menu music" });
  const from = await tile.boundingBox();
  const to = await page.getByRole("region", { name: "In progress", exact: true }).boundingBox();
  if (!from || !to) throw new Error("drag target missing");
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2, { steps: 20 });
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 12, from.y + from.height / 2 + 6, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2, to.y + 150, { steps: 45 });
  await wait(250);
  await page.mouse.up();
  await expect(
    page.getByRole("region", { name: "In progress", exact: true }).getByText("Main menu music"),
  ).toBeVisible();
  await wait(1100);
  mark("drag:end");

  // Scene 3: a card's details.
  mark("card:start");
  await caption("Checklists, estimates and blockers");
  const boss = page.locator("article").filter({ hasText: "Boss fight: phase 2" });
  await glideTo(boss, 25);
  await page.mouse.down();
  await page.mouse.up();
  await boss.getByRole("link").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await wait(400);
  await zoom(1.2, 0.95, 0.08);
  await wait(2200);
  await zoom(1);
  await wait(500);
  mark("card:end");
  await page.keyboard.press("Escape");

  // Scene 4: the List view.
  await page.goto(list);
  await page.waitForLoadState("networkidle");
  await wait(300);
  mark("list:start");
  await caption("List view, sorted by due date");
  await glideTo(page.getByRole("columnheader", { name: /Due/ }), 30);
  await wait(500);
  await glideTo(page.locator("tbody tr").nth(3), 30);
  await wait(1200);
  mark("list:end");

  // Scene 5: Activity filtered to Claude - its changes, and Undo.
  await page.goto("/activity?who=claude");
  await page.waitForLoadState("networkidle");
  await wait(300);
  mark("activity:start");
  await caption("Every change Claude makes is logged, and undoable");
  await zoom(1.18, 0.5, 0.22);
  await wait(900);
  const undo = page.getByRole("button", { name: /^Undo:/ }).first();
  await glideTo(undo, 30);
  await wait(400);
  await undo.click();
  await expect(page.getByText("Undone.")).toBeVisible();
  await wait(1400);
  await zoom(1);
  await caption(null);
  await wait(500);
  mark("activity:end");

  // End card.
  await page.evaluate(() =>
    window.demo.end(
      true,
      "Creator Board",
      "Next.js · Supabase · an MCP server for Claude",
      "kanban-ultra-sp.vercel.app",
    ),
  );
  await wait(500);
  mark("end:start");
  await wait(1800);
  mark("end:end");

  const video = page.video();
  await recording.close();
  const raw = await video?.path();
  if (!raw) throw new Error("no video recorded");
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/scenes.json`, JSON.stringify({ raw, marks }, null, 2));
});
