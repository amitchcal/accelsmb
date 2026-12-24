import { readFileSync, writeFileSync } from "node:fs";
import { expect, type Browser, type Page } from "@playwright/test";

export const ADMIN = "+916000000001", OWNER = "+916000000011", MANAGER = "+916000000012";

type Cookies = Awaited<ReturnType<ReturnType<Page["context"]>["cookies"]>>;
const file = `e2e-sessions-${process.env.E2E_SLOT || 0}.json`; // emptied by server.mjs at each start; only for the throwaway database
const all = () => JSON.parse(readFileSync(file, "utf8")) as Record<string, Cookies>;
/** Reuses one session per person for the whole run, so the site's own sign-in limit is not reached. */
export const jar = {
  get: (phone: string): Cookies | undefined => all()[phone],
  set: (phone: string, c: Cookies) => writeFileSync(file, JSON.stringify({ ...all(), [phone]: c })),
  delete: (phone: string) => { const { [phone]: _, ...rest } = all(); writeFileSync(file, JSON.stringify(rest)); },
};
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

/** Sets the sample restaurant's opening hours to all day, so the time the tests run at does not matter. */
export async function openAllDay(browser: Browser) {
  const site = `http://localhost:${3100 + Number(process.env.E2E_SLOT || 0)}`, c = await browser.newContext({ baseURL: site }), page = await c.newPage();
  await signIn(page, ADMIN);
  await page.getByRole("link", { name: /Demo Biryani House/ }).first().click(); await page.waitForURL(/tenants\/[0-9a-f-]{36}/);
  const id = /tenants\/([0-9a-f-]{36})/.exec(page.url())![1]!, day = { open: "00:00", close: "00:00" };
  const t = (await (await page.request.get(`/api/v1/tenants/${id}`)).json()) as { profile: object };
  const r = await page.request.put(`/api/v1/tenants/${id}/profile`, { headers: { origin: site }, data: { ...t.profile, hours: Object.fromEntries(["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, day])) } });
  expect(r.status(), await r.text()).toBe(200);
  await c.close();
}
