import { expect, test, type Browser, type Page } from "@playwright/test";
import { ADMIN, OWNER, noSidewaysScroll, openAllDay, signIn } from "./helpers";

const shot = (page: Page, name: string, fullPage = true) => page.screenshot({ path: `e2e-shots/${test.info().project.name}-${name}.png`, fullPage });
const who = () => ({ desktop: { name: "Rina Desktop", phone: "9830000081" }, android: { name: "Rina Android", phone: "9830000082" }, iphone: { name: "Rina Iphone", phone: "9830000083" } })[test.info().project.name]!;
const TILE = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mM8c+bMfwAGgAL+3m0pWQAAAABJRU5ErkJggg==", "base64");
/** Tests never use OpenStreetMap's free server. The pictures are replaced on the way. */
const tiles = (page: Page) => page.route("https://tile.openstreetmap.org/**", (r) => r.fulfill({ contentType: "image/png", body: TILE }));
const watch = (page: Page) => { const bad: string[] = []; page.on("pageerror", (e) => bad.push(e.message)); page.on("console", (m) => { if (m.type() === "error" && !/status of 4\d\d/.test(m.text())) bad.push(m.text()); }); return bad; };
async function person(browser: Browser, phone?: string, extra: object = {}) { const c = await browser.newContext({ ...test.info().project.use, ...extra, baseURL: test.info().project.use.baseURL }), page = await c.newPage(); await tiles(page); if (phone) await signIn(page, phone); return { c, page }; }

test.beforeAll(({ browser }) => openAllDay(browser));

async function fillOrder(page: Page) {
  await page.goto("/demo-biryani"); await page.getByRole("link", { name: "Order online" }).first().click();
  await page.getByRole("button", { name: "Add: Mutton Biryani" }).click(); await page.getByRole("button", { name: "One more: Mutton Biryani" }).click(); await page.getByRole("button", { name: "Add: Firni" }).click();
  await noSidewaysScroll(page); await shot(page, "order-menu", false);
  await page.getByRole("button", { name: /Continue/ }).click();
  await page.getByRole("button", { name: "Use my location" }).click();
  await page.getByLabel("Flat, building and street").fill("5 Sample Lane, second floor"); await page.getByLabel("Your name").fill(who().name); await page.getByLabel("Mobile number").fill(who().phone);
}

test("from basket to doorstep: order, pay, ring, accept, rider, live map, code", async ({ browser }) => {
  test.setTimeout(90_000);
  const customer = await person(browser, undefined, { geolocation: { latitude: 22.56, longitude: 88.36 }, permissions: ["geolocation"] }), p = customer.page, bad = watch(p);
  await fillOrder(p);
  await expect(p.getByText("Delivery fee")).toBeVisible(); await expect(p.getByRole("button", { name: /Place order ₹/ })).toBeEnabled();
  await noSidewaysScroll(p); await shot(p, "order-checkout");
  await p.getByRole("button", { name: /Place order/ }).click();
  await expect(p.getByText("Practice payment. No money moves.")).toBeVisible(); await expect(p.getByRole("heading", { name: "Waiting for your payment" })).toBeVisible();
  await p.getByRole("button", { name: /Pay now/ }).click();
  await expect(p.getByRole("heading", { name: "The outlet has your order" })).toBeVisible(); await noSidewaysScroll(p); await shot(p, "order-placed");
  const number = /Order (\d+)/.exec(await p.locator("main").innerText())![1]!;

  const staff = await person(browser, OWNER), s = staff.page, worse = watch(s);
  await expect(s.getByRole("alert").filter({ hasText: "New orders waiting" })).toBeVisible();
  await s.getByRole("link", { name: "Orders", exact: true }).click();
  const card = s.getByRole("listitem").filter({ hasText: `#${number} ` }); await expect(card).toContainText("2 × Mutton Biryani"); await noSidewaysScroll(s); await shot(s, "order-board");
  await card.getByRole("button", { name: "Accept" }).click();
  await card.getByRole("button", { name: "Start preparing" }).click(); await card.getByRole("button", { name: "Mark as ready" }).click(); await card.getByRole("link", { name: "Give to a rider" }).click();
  await expect(p.getByRole("heading", { name: "Your order is being prepared" })).toBeVisible({ timeout: 10_000 });
  await s.getByRole("button", { name: "Sample Rider" }).click();
  const href = decodeURIComponent((await s.getByRole("link", { name: "Send the link to the rider on WhatsApp" }).getAttribute("href"))!), link = /https?:\/\/localhost\S+\/dispatch\/\S+/.exec(href)![0];

  const rider = await person(browser, undefined, { geolocation: { latitude: 22.557, longitude: 88.356 }, permissions: ["geolocation"] }), r = rider.page, worst = watch(r);
  await r.goto(link); await expect(r.getByText("5 Sample Lane, second floor")).toBeVisible(); await noSidewaysScroll(r); await shot(r, "rider");
  await r.getByRole("button", { name: "I have the order, start delivery" }).click();
  await expect(p.getByRole("heading", { name: "Your order is on its way" })).toBeVisible({ timeout: 10_000 });
  await expect(p.locator(".map-dot.rider")).toBeVisible({ timeout: 15_000 });
  const code = (await p.locator("strong.tracking-widest").innerText()).trim(); expect(code).toMatch(/^\d{4}$/); await noSidewaysScroll(p); await shot(p, "order-track");
  await expect(s.locator(".map-dot.rider")).toBeVisible({ timeout: 10_000 }); await shot(s, "order-staff");
  await r.getByLabel("Ask the customer").fill(code === "0000" ? "0001" : "0000"); await r.getByRole("button", { name: "Delivered" }).click(); await expect(r.getByText("That is not the customer's code. Ask again.")).toBeVisible(); await shot(r, "rider-code");
  await r.getByLabel("Ask the customer").fill(code); await r.getByRole("button", { name: "Delivered" }).click(); await expect(r.getByRole("heading", { name: "Delivered. Thank you." })).toBeVisible();
  await r.reload(); await expect(r.getByText("5 Sample Lane")).toHaveCount(0);
  await expect(p.getByRole("heading", { name: "Your order was handed over" })).toBeVisible({ timeout: 10_000 }); await expect(p.getByRole("button", { name: "Print or save receipt" })).toBeVisible();
  expect([...bad, ...worse, ...worst]).toEqual([]);
  for (const x of [customer, staff, rider]) await x.c.close();
});

test("a cash order waits for the customer, and refusing a paid order returns the money", async ({ browser }) => {
  test.setTimeout(60_000);
  const place = { geolocation: { latitude: 22.56, longitude: 88.36 }, permissions: ["geolocation"] };
  const a = await person(browser, undefined, place), p = a.page; await fillOrder(p);
  await p.getByLabel("Cash, when it arrives").check(); await p.getByRole("button", { name: /Place order/ }).click();
  await expect(p.getByRole("heading", { name: "Confirm this order from your WhatsApp" })).toBeVisible(); await shot(p, "order-cash");
  await p.getByRole("button", { name: "Cancel order" }).click(); await p.getByRole("button", { name: "Cancel order" }).click(); await expect(p.getByRole("heading", { name: "This order was cancelled" })).toBeVisible();
  await fillOrder(p); await p.getByRole("button", { name: /Place order/ }).click(); await p.getByRole("button", { name: /Pay now/ }).click(); await expect(p.getByRole("heading", { name: "The outlet has your order" })).toBeVisible();
  const number = /Order (\d+)/.exec(await p.locator("main").innerText())![1]!, staff = await person(browser, OWNER), s = staff.page;
  await s.goto("/app/orders"); await s.getByRole("link", { name: new RegExp(`#${number} `) }).click(); await s.getByRole("button", { name: "Refuse" }).click();
  await s.getByLabel("Tell the customer why").fill("The kitchen is closed today"); await s.getByRole("button", { name: "Refuse" }).click(); await expect(s.getByText("Refunded in full")).toBeVisible({ timeout: 10_000 });
  await expect(p.getByText("The kitchen is closed today")).toBeVisible({ timeout: 10_000 }); await expect(p.getByText("Your full payment was returned.")).toBeVisible({ timeout: 10_000 });
  await a.c.close(); await staff.c.close();
});

test("a place too far away is refused, and a branch sees only itself", async ({ browser }) => {
  const a = await person(browser, undefined, { geolocation: { latitude: 23.2, longitude: 88.36 }, permissions: ["geolocation"] }); await fillOrder(a.page);
  await expect(a.page.getByText("We do not deliver to that place yet.")).toBeVisible(); await expect(a.page.getByRole("button", { name: "Place order" })).toBeDisabled(); await a.c.close();
  const b = await person(browser, "+916000000013"); await expect(b.page.getByText("Salt Lake outlet")).toBeVisible();
  await b.page.getByRole("link", { name: "Orders", exact: true }).click(); await expect(b.page.getByRole("heading", { name: "Orders" })).toBeVisible(); await expect(b.page.getByText("Mutton Biryani")).toHaveCount(0); await b.c.close();
});

test("the agency sets outlets, ordering rules and payment", async ({ page }) => {
  await tiles(page); const bad = watch(page); await signIn(page, ADMIN); await page.getByRole("link", { name: /Demo Biryani House/ }).first().click();
  const box = page.locator("#ordering"); await box.getByRole("button", { name: "Edit Salt Lake outlet" }).click(); await box.getByLabel("Delivers up to (km)").fill("6"); await box.getByRole("button", { name: "Save outlet" }).click();
  await expect(box.getByText("Delivers up to 6 km.")).toBeVisible(); await expect(box.getByText("Not connected.")).toBeVisible(); await noSidewaysScroll(page); await box.screenshot({ path: `e2e-shots/${test.info().project.name}-agency-ordering.png` });
  expect(bad).toEqual([]);
});
