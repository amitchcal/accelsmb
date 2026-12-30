import { expect, test } from "@playwright/test";
import { ADMIN, MANAGER, OWNER, jar, noSidewaysScroll, signIn } from "./helpers";

test("agency sees client health, urgent first, and opens a client", async ({ page }) => {
  await signIn(page, ADMIN);
  await expect(page.getByRole("heading", { name: "Clients" })).toBeVisible();
  await expect(page.locator("main li[data-testid]").first()).toContainText("Demo Mishti Bhandar");
  await expect(page.getByTestId("client-demo-salon")).toContainText("Budget above 80%");
  await noSidewaysScroll(page);
  await page.screenshot({ path: `e2e-shots/${test.info().project.name}-admin.png`, fullPage: true });
  await page.getByLabel("Go to client").selectOption({ label: "Demo Biryani House" });
  await expect(page).toHaveURL(/\/admin\/tenants\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: "Demo Biryani House" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save profile" })).toBeVisible();
  await noSidewaysScroll(page);
  await page.screenshot({ path: `e2e-shots/${test.info().project.name}-client.png`, fullPage: true });
});

test("agency adds a client, sets hours and a price, and the values survive a reload", async ({ page }) => {
  const n = { desktop: "76", android: "77", iphone: "78" }[test.info().project.name]!;
  await signIn(page, ADMIN);
  await page.getByRole("link", { name: "Add client" }).click();
  await page.getByLabel("Business name").fill(`E2E Clinic ${n}`);
  await page.getByLabel("Type of business").selectOption("clinic");
  await page.getByLabel("Owner's name").fill("E2E Owner");
  await page.getByLabel("Owner's mobile number").fill(`60000000${n}`);
  await page.getByRole("button", { name: "Add client" }).click();
  await expect(page.getByRole("heading", { name: `E2E Clinic ${n}` })).toBeVisible();
  await page.getByRole("switch", { name: "Open on Monday" }).click();
  await page.getByLabel("Monday opens").fill("09:30");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.locator("#profile").getByRole("status")).toHaveText("Saved");
  await page.getByRole("button", { name: "Add item" }).click();
  await page.getByLabel("Item name").fill("Consultation");
  await page.getByLabel("Category").fill("Visits");
  await page.getByLabel("Price (₹)").fill("499.50");
  await page.locator("form").getByRole("button", { name: "Add item" }).click();
  await expect(page.getByText("₹499.50", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Monday opens")).toHaveValue("09:30");
  await expect(page.getByText("₹499.50", { exact: true })).toBeVisible();
});

test("owner marks an item out of stock and it stays that way", async ({ page }) => {
  await signIn(page, OWNER);
  await noSidewaysScroll(page);
  await page.screenshot({ path: `e2e-shots/${test.info().project.name}-home.png` });
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Stock" }).click();
  await expect(page.getByRole("button", { name: "Add item" })).toHaveCount(0);
  const sw = page.getByRole("switch", { name: /^Firni/ });
  await expect(sw).toHaveAttribute("aria-checked", "true");
  const saved = page.waitForResponse((r) => r.url().endsWith("/stock") && r.request().method() === "PUT");
  await sw.click();
  expect((await saved).status()).toBe(200);
  await page.reload();
  await expect(sw).toHaveAttribute("aria-checked", "false");
  await page.screenshot({ path: `e2e-shots/${test.info().project.name}-stock.png` });
  const undone = page.waitForResponse((r) => r.url().endsWith("/stock") && r.request().method() === "PUT");
  await sw.click(); await undone;
});

test("owner is turned away from the agency area, and from another client's data", async ({ page }) => {
  await signIn(page, OWNER);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/app$/);
  expect((await page.request.get("/api/v1/health/tenants")).status()).toBe(403);
});

test("language changes across the app and is remembered", async ({ page }) => {
  await signIn(page, MANAGER);
  await page.goto("/app/settings");
  await page.locator("select").selectOption("bn");
  await expect(page.getByRole("heading", { name: "সেটিংস" })).toBeVisible();
  await page.goto("/app/stock");
  await expect(page.getByPlaceholder("আইটেম খুঁজুন")).toBeVisible();
  await page.screenshot({ path: `e2e-shots/${test.info().project.name}-bengali.png` });
  await page.goto("/app/settings");
  await page.locator("select").selectOption("en");
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
});

test("can be installed, and shows a helpful page when offline", async ({ page, context }) => {
  test.skip(test.info().project.use.browserName === "webkit", "Playwright's WebKit does not run service workers offline");
  const m = await (await page.request.get("/manifest.webmanifest")).json();
  expect(m).toMatchObject({ display: "standalone", start_url: "/" });
  for (const i of m.icons) expect((await page.request.get(i.src)).status()).toBe(200);
  await page.goto("/login");
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "No internet connection" })).toBeVisible();
});

test("signing out ends the session", async ({ page }) => {
  test.skip(test.info().project.name !== "desktop", "One device is enough; this ends the shared session");
  await signIn(page, OWNER);
  await page.goto("/app/settings");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.context().addCookies(jar.get(OWNER)!); // an old copy of the cookie must be useless too
  jar.delete(OWNER);
  await page.goto("/app");
  await expect(page).toHaveURL(/\/login$/);
});
