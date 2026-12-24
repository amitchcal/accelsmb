import { readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";

export const ADMIN = "+916000000001", OWNER = "+916000000011", MANAGER = "+916000000012";

/** Reuses one session per person and browser type, so the sign-in limit is not reached. */
export const jar = new Map<string, Awaited<ReturnType<ReturnType<Page["context"]>["cookies"]>>>();
export async function signIn(page: Page, phone: string) {
  const saved = jar.get(phone);
  if (saved) { await page.context().addCookies(saved); await page.goto("/"); return; }
  await page.goto("/login");
  await page.getByLabel("Mobile number").fill(phone.slice(3));
  await page.getByRole("button", { name: "Send code" }).click();
  await page.getByLabel("6-digit code").waitFor();
  const code = [...readFileSync(`e2e-server-${process.env.E2E_SLOT || 0}.log`, "utf8").matchAll(new RegExp(`code for \\${phone}: (\\d{6})`, "g"))].at(-1)![1]!;
  await page.getByLabel("6-digit code").fill(code);
  await page.getByRole("button", { name: "Verify and continue" }).click();
  await page.waitForURL(/\/(admin|app)$/);
  jar.set(phone, await page.context().cookies());
}
export const noSidewaysScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

