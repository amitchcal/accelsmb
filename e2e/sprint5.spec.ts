import { expect, test, type Page } from "@playwright/test";
import { ADMIN, OWNER, noSidewaysScroll, signIn } from "./helpers";

// The owner's and the shop's view, switches, being found, the audit of a new business, companies and letters.
const SHOP = "+916000000015", SWEETS = "+916000000031", GYM = "+916000000081";
const n = () => `${test.info().project.name} ${Date.now() % 1e6}`;
const watch = (page: Page) => { const bad: string[] = []; page.on("pageerror", (e) => bad.push(e.message)); page.on("console", (m) => { if (m.type === "error" && !/Failed to load resource/.test(m.text())) bad.push(m.text()); }); return bad; };
const client = async (page: Page, name: RegExp) => { await page.goto("/admin"); await page.getByRole("link", { name }).first().click(); await page.waitForURL(/tenants\/[0-9a-f-]{36}/); return page.url(); };

test("one sign-in, two homes (OWN-01)", async ({ page }) => {
  const bad = watch(page);
  await signIn(page, OWNER); await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible(); await expect(page.getByText("₹").first()).toBeVisible(); await expect(page.getByText("Before you started").first()).toBeVisible(); await noSidewaysScroll(page);
  await page.goto("/app/team"); const row = (n: string) => page.getByRole("listitem").filter({ hasText: n }); await expect(row("Sample Owner One").getByText(/Owner$/)).toBeVisible(); await expect(row("Sample Owner One").getByRole("combobox")).toHaveCount(0); await expect(row("Sample Owner One").getByRole("switch")).toHaveCount(0); await expect(row("Sample Shop Staff").getByLabel("What they may see")).toHaveValue("operator");
  await page.context().clearCookies(); await signIn(page, SHOP); await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Your work now" })).toBeVisible(); await expect(page.getByText("₹")).toHaveCount(0); await noSidewaysScroll(page);
  for (const p of ["growth", "corporate", "reports", "features", "team"]) { const r = await page.goto(`/app/${p}`); expect(r!.status() === 404 || !page.url().endsWith(`/${p}`), p).toBe(true); }
  expect(bad).toEqual([]);
});

test("the agency switches a feature off and on, and the client sees it at once (OWN-03)", async ({ page }) => {
  await signIn(page, ADMIN); const url = await client(page, /Demo Strong Gym/), sw = page.locator("#switches").getByRole("switch", { name: "Requests to us" });
  await expect(sw).toHaveAttribute("aria-checked", "true"); await sw.click(); await expect(sw).toHaveAttribute("aria-checked", "false"); await noSidewaysScroll(page);
  await page.context().clearCookies(); await signIn(page, GYM); expect((await page.goto("/app/support"))!.status()).toBe(404);
  await page.goto("/app/features"); const ask = page.getByRole("button", { name: "Ask to switch on: Requests to us" }); await ask.click(); await expect(page.getByText("Asked for", { exact: false }).first()).toBeVisible(); await noSidewaysScroll(page);
  await page.context().clearCookies(); await signIn(page, ADMIN); await page.goto(url); await page.getByRole("button", { name: /^Asked for \(1\)/ }).click(); await sw.click(); await expect(page.getByRole("button", { name: "Asked for (0)" })).toBeVisible();
  await page.context().clearCookies(); await signIn(page, GYM); expect((await page.goto("/app/support"))!.status()).toBe(200);
});

test("an owner corrects the details and sees before and now (GET-01 to GET-04)", async ({ page }) => {
  const bad = watch(page); await signIn(page, SWEETS); await page.goto("/app/discovery");
  await page.getByRole("button", { name: "Your details" }).click(); await page.getByLabel("City", { exact: true }).fill("Kolkata"); await page.getByLabel(/Areas/).fill("Salt Lake, Lake Town"); await noSidewaysScroll(page);
  await page.getByRole("button", { name: "Save", exact: true }).click(); await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await page.goto("/app/growth"); await page.getByRole("button", { name: "Figures from before, and targets" }).click(); await page.locator('input[name="b_enquiries"]').fill("33"); await page.getByRole("button", { name: "Save", exact: true }).click(); await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await expect(page.getByText("33", { exact: true }).first()).toBeVisible(); await noSidewaysScroll(page); expect(bad).toEqual([]);
});

test("an audit sells the software: now, and where it can go (GET-05)", async ({ page, browser }) => {
  const bad = watch(page), name = `Sample Audit ${n()}`; await signIn(page, ADMIN); await page.goto("/admin/prospects"); await page.getByRole("button", { name: "Add one" }).click(); await page.getByLabel("Business name").fill(name); await page.getByRole("button", { name: "Add prospect" }).click();
  const row = page.getByRole("listitem").filter({ hasText: name }); await row.getByRole("button", { name: "Audit this business" }).click();
  await row.locator('select[name="mapsListed"]').selectOption("yes"); await row.locator('select[name="ordersOnline"]').selectOption("no"); await row.locator('input[name="b_orders"]').fill("100"); await row.locator('input[name="g_orders"]').fill("150"); await noSidewaysScroll(page);
  await row.getByRole("button", { name: "Save the audit" }).click(); const link = row.getByRole("link", { name: "Open report" }); await expect(link).toBeVisible();
  const guest = await (await browser.newContext({ ...test.info().project.use, baseURL: test.info().project.use.baseURL! })).newPage(), href = (await link.getAttribute("href"))!; await guest.goto(href);
  await expect(guest.getByText(name)).toBeVisible(); await expect(guest.getByRole("cell", { name: "150" })).toBeVisible(); await expect(guest.getByText("33%")).toBeVisible(); await noSidewaysScroll(guest);
  for (const l of ["hi", "bn", "hinglish"]) { await guest.goto(`${href}?lang=${l}`); await expect(guest.getByText(name)).toBeVisible(); await noSidewaysScroll(guest); }
  expect((await guest.goto("/audit/aaaaaaaaaaaaaaaaaaaaaaaa"))!.status()).toBe(404); await guest.context().close(); expect(bad).toEqual([]);
});

test("find companies, add them, and start letters after the owner's yes (COR-01 to COR-06)", async ({ page }) => {
  const bad = watch(page), name = `Letters ${n()}`; await signIn(page, OWNER); await page.goto("/app/corporate"); await expect(page.getByText("Sample Software Park")).toBeVisible();
  await page.getByRole("button", { name: "Find", exact: true }).click(); await page.getByRole("button", { name: "Find companies" }).click(); await expect(page.getByText("Sample Softworks")).toBeVisible(); await noSidewaysScroll(page);
  await page.getByRole("button", { name: "Letters", exact: true }).click(); await page.getByRole("button", { name: "New letters" }).click(); await page.locator('input[name="name"]').fill(name); await noSidewaysScroll(page); await page.getByRole("button", { name: "Save", exact: true }).click();
  const card = page.getByRole("listitem").filter({ hasText: name }); await expect(card.getByText("Waiting for your approval")).toBeVisible(); await card.getByRole("button", { name: /Approve/ }).click(); await expect(card.getByRole("button", { name: /Pause/ })).toBeVisible(); await card.getByRole("button", { name: /Pause/ }).click();
  await page.getByRole("button", { name: "Mailbox", exact: true }).click(); await expect(page.getByLabel("Email address")).toBeVisible(); await noSidewaysScroll(page); expect(bad).toEqual([]);
});
