import { expect, type Page } from "@playwright/test";

/** Signs in through the real login form (English labels: the test browser asks for English). */
export async function logIn(page: Page, email: string | undefined, password: string | undefined) {
  if (!email || !password) throw new Error("global-setup did not create this test user");
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard", level: 1 })).toBeVisible();
}
