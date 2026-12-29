import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { ADMIN, noSidewaysScroll, signIn } from "./helpers";
// Opens every screen of every kind of business and looks for errors, missing texts and sideways scrolling.
const OWNERS: Record<string, string> = { biryani: "+916000000011", salon: "+916000000021", sweets: "+916000000031", restaurant: "+916000000041", grocer: "+916000000051", pharmacy: "+916000000061", clinic: "+916000000071", gym: "+916000000081", coaching: "+916000000091", lab: "+916000000101", finance: "+916000000111" };
const dir = process.env.SHOTS;
test.describe.configure({ timeout: 180_000 });
function watch(page: Page) {
  const bad: string[] = [];
  page.on("pageerror", (e) => bad.push(`${page.url()} ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") bad.push(`${page.url()} ${m.text()}`); });
  page.on("response", (r) => { if (r.status() >= 400 && r.url().includes("localhost")) bad.push(`${r.status()} ${r.url()}`); });
  return bad;
}
async function look(page: Page, path: string, name: string, bad: string[]) {
  await page.goto(path); await page.waitForLoadState("networkidle");
  const at = test.info().project.name;
  await expect(page.locator("h1, h2").first(), path).toBeVisible();
  await noSidewaysScroll(page).catch(() => bad.push(`${path} scrolls sideways`));
  if (await page.getByText(/^(Loading|undefined|NaN)/).count()) bad.push(`${path} still loading or shows a missing value`);
  if (dir) { mkdirSync(`${dir}/${at}`, { recursive: true }); await page.screenshot({ path: `${dir}/${at}/${name}.png`, fullPage: true }); }
}
for (const [kind, phone] of Object.entries(OWNERS)) test(`every owner screen opens: ${kind}`, async ({ page }) => {
  test.skip(test.info().project.name === "android", "same width as iPhone");
  const bad = watch(page);
  await signIn(page, phone); await page.goto("/app/settings");
  const links = [...new Set(await page.locator('a[href^="/app"]').evaluateAll((a) => a.map((x) => x.getAttribute("href")!)))];
  expect(links.length).toBeGreaterThan(8);
  for (const l of links) await look(page, l, `${kind}${l.replaceAll("/", "-")}`, bad);
  expect(bad).toEqual([]);
});
test("every public page opens", async ({ page }) => {
  const bad = watch(page), pages: Record<string, string[]> = { "demo-biryani": ["", "/order", "/club", "/estimate", "/areas", "/areas/sample-lake"], "demo-salon": ["", "/book", "/club", "/estimate"], "demo-sweets": ["", "/order", "/estimate"], "demo-restaurant": ["", "/book", "/order"], "demo-grocer": ["", "/send", "/order"], "demo-pharmacy": ["", "/send", "/order"], "demo-clinic": ["", "/book", "/send"], "demo-gym": ["", "/book"], "demo-coaching": ["", "/book", "/send"], "demo-lab": ["", "/book", "/estimate", "/send"], "demo-finance": ["", "/book"] };
  for (const [slug, list] of Object.entries(pages)) for (const p of list) await look(page, `/${slug}${p}`, `site-${slug}${p.replace("/", "-")}`, bad);
  expect(bad).toEqual([]);
});
test("every agency screen opens", async ({ page }) => {
  test.skip(test.info().project.name === "android", "same width as iPhone");
  const bad = watch(page); await signIn(page, ADMIN);
  for (const p of ["", "/requests", "/content", "/prospects", "/economics", "/agency"]) await look(page, `/admin${p}`, `admin${p.replace("/", "-")}`, bad);
  await page.goto("/admin"); const client = await page.getByRole("link", { name: /Biryani/ }).first().getAttribute("href");
  await look(page, client!, "admin-client", bad);
  const tools = await page.getByRole("navigation", { name: "Tools" }).getByRole("link").evaluateAll((a) => a.map((x) => x.getAttribute("href")!));
  for (const l of tools) await look(page, l, `admin-tool-${l.split("/").at(-1)}`, bad);
  expect(bad).toEqual([]);
});
