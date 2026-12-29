import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { TOOLS } from "../packages/core/src/tools";
// Every tool in the phone app, for all the sample businesses, and whole jobs done in it. Drawn by a browser, not a real handset.
const slot = Number(process.env.E2E_SLOT || 0);
test.use({ baseURL: `http://localhost:${3200 + slot}` });
test.describe.configure({ timeout: 120_000 });
const OWNERS = { biryani: "011", salon: "021", sweets: "031", restaurant: "041", grocer: "051", pharmacy: "061", clinic: "071", gym: "081", coaching: "091", lab: "101", finance: "111" };
async function signIn(page: Page, end: string) {
  const phone = `+916000000${end}`;
  await page.goto("/"); await page.getByLabel("Mobile number").fill(phone.slice(3)); await page.getByRole("button", { name: "Send code" }).click(); await page.getByLabel("6-digit code").waitFor();
  await page.getByLabel("6-digit code").fill([...readFileSync(`e2e-server-${slot}.log`, "utf8").matchAll(new RegExp(`code for \\${phone}: (\\d{6})`, "g"))].at(-1)![1]!);
  await page.getByRole("button", { name: "Verify and continue" }).click(); await expect(page.getByText(/^(Waiting for you|Your work now)$/)).toBeVisible();
}
for (const [kind, end] of Object.entries(OWNERS)) test(`every app tool opens: ${kind}`, async ({ page }) => {
  test.skip(test.info().project.name !== "android", "One phone is enough");
  const faults: string[] = [];
  page.on("pageerror", (e) => faults.push(e.message)); page.on("response", (r) => { if (r.status() >= 400) faults.push(`${r.status()} ${r.url()}`); });
  await signIn(page, end); await page.getByRole("tab", { name: /Settings/ }).click(); await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  const names = (await page.getByRole("button").allInnerTexts()).map((x) => x.trim()); let opened = 0;
  const { translate } = await import("../packages/core/src/i18n");
  for (const tool of TOOLS) {
    if (!names.includes(translate("en", tool.label))) continue;
    await page.goto(`/tool/${tool.id}`); await expect(page.getByLabel("Loading")).toHaveCount(0); await page.waitForLoadState("networkidle");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), tool.id).toBeLessThanOrEqual(0);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/app-${kind}-${tool.id}.png` });
    opened++;
  }
  expect(opened).toBeGreaterThan(6); expect(faults).toEqual([]);
});
test("jobs done in the app: booking, bill, stock count, request, customer", async ({ page }) => {
  test.skip(test.info().project.name !== "iphone", "One phone is enough");
  const id = String(Date.now()).slice(-6);
  await signIn(page, "021"); await page.goto("/tool/bookings");
  await page.getByRole("button", { name: "Add a booking" }).click(); await page.getByRole("radio", { name: "Chair with Riya" }).click(); const times = page.getByRole("radiogroup", { name: "Time" }).getByRole("radio");
  // The salon is shut on Mondays, so the test takes the next day that is not one.
  const day = [2, 3].map((d) => new Date(Date.now() + 5.5 * 3.6e6 + d * 8.64e7)).find((d) => d.getUTCDay() !== 1)!.toISOString().slice(0, 10).split("-").reverse().join("/");
  await page.getByLabel("Day", { exact: true }).fill(day); await times.first().waitFor();
  await times.last().click(); await page.getByLabel("Name", { exact: true }).fill(`App Booking ${id}`); await page.getByLabel("Mobile number", { exact: true }).fill(`98${id}11`); await page.getByRole("button", { name: "Add a booking" }).last().click(); await expect(page.getByText("Saved")).toBeVisible();
  await page.goto("/tool/bills"); await page.getByRole("button", { name: "New estimate or invoice" }).click(); await page.getByLabel("Search name or number").fill("Sample Asha"); await page.getByRole("radio", { name: "Sample Asha" }).click(); await page.getByRole("radio", { name: "Invoice" }).click();
  await page.getByLabel("What is it for?").fill(`App bill ${id}`); await page.getByLabel("Item or service 1").fill("Hair spa"); await page.getByRole("button", { name: "Create and send" }).click(); await expect(page.getByText("Check what you entered and try again.")).toBeVisible();
  await page.getByLabel(/^Price/).fill("800"); await page.getByRole("button", { name: "Create and send" }).click(); await expect(page.getByText(`App bill ${id}`)).toBeVisible();
  await page.getByRole("button", { name: "Money received by" }).first().click(); await page.getByRole("button", { name: "Cash", exact: true }).click(); await expect(page.getByText("Paid, Cash").first()).toBeVisible();
  await page.goto("/tool/support"); await page.getByLabel("Message").fill(`App request ${id}`); await page.getByRole("button", { name: "Send to our team" }).click(); await expect(page.getByText(`App request ${id}`).last()).toBeVisible(); await expect(page.getByLabel("Message")).toHaveValue("");
  await page.goto("/customers"); await page.getByRole("link", { name: /Sample Asha/ }).first().click(); await page.getByRole("switch", { name: "We may call them with the AI" }).click(); await page.getByLabel("What is the call about?").fill("Remind about the visit"); await page.getByRole("button", { name: "Call", exact: true }).click(); await expect(page.getByText("Remind about the visit")).toBeVisible();
});
test("two homes in the app, and a company added on the phone (OWN-01, COR-01)", async ({ page }) => {
  test.skip(test.info().project.name !== "iphone", "One phone is enough");
  const name = `App Company ${String(Date.now()).slice(-6)}`;
  await signIn(page, "015"); await expect(page.getByText("Your work now")).toBeVisible(); await expect(page.getByText("₹")).toHaveCount(0); await page.goto("/tool/corporate"); await expect(page.getByText("Companies, letters")).toHaveCount(0); await expect(page.getByRole("button", { name: "Add organisation" })).toHaveCount(0);
  await page.goto("/"); await page.getByRole("tab", { name: /Settings/ }).click(); await page.getByRole("button", { name: "Sign out" }).click(); await expect(page.getByLabel("Mobile number")).toBeVisible(); await signIn(page, "031"); await expect(page.getByText("Before you started").first()).toBeVisible();
  await page.goto("/tool/corporate"); await page.getByRole("button", { name: /^Add/ }).first().click(); await page.getByLabel("Name", { exact: true }).fill(name); await page.getByRole("button", { name: /^Add/ }).last().click(); await expect(page.getByText(name, { exact: true })).toBeVisible();
});
test("content in the app: the owner reads and approves two posts, then marks one as posted", async ({ page }) => {
  test.skip(test.info().project.name !== "iphone", "One phone is enough");
  await signIn(page, "011"); await page.goto("/tool/content"); await expect(page.getByText("Sunday biryani")).toBeVisible(); await expect(page.getByRole("button", { name: "Approve", exact: true })).toHaveCount(0);
  for (const words of ["Our Mutton Biryani is slow-cooked", "Planning a party?"]) { await page.getByRole("button", { name: "Open and read" }).first().click(); await expect(page.getByText(words)).toBeVisible(); }
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/app-content-approve.png`, fullPage: true });
  await page.getByRole("button", { name: "Approve all you have opened (2)" }).click(); await expect(page.getByText("Nothing is waiting for you.")).toBeVisible(); await expect(page.getByText("Approved, ready to post")).toHaveCount(3);
  // The first one that can still be opened is the earliest approved post.
  await page.getByRole("button", { name: "Open and read" }).first().click(); const posted = page.getByText("Posted", { exact: true }), before = await posted.count(); await page.getByRole("button", { name: "I have posted it" }).click(); await expect(posted).toHaveCount(before + 1);
});
test("content in the app: the owner sends a photo with permission", async ({ page }) => {
  test.skip(test.info().project.name !== "android", "one phone is enough");
  await signIn(page, "011"); await page.goto("/tool/content"); await page.getByRole("button", { name: "Send a photo" }).click(); await expect(page.getByRole("button", { name: "Send a photo" })).toHaveCount(0);
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Choose the photo" }).click()]);
  await chooser.setFiles({ name: "plate.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAEBgIApD5fRAAAAABJRU5ErkJggg==", "base64") });
  await page.getByLabel("What the photo shows").fill("A plate from the app"); await page.getByLabel(/^This photo is ours/).click(); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/app-photo.png`, fullPage: true });
  await page.getByRole("button", { name: "Send a photo" }).click(); await expect(page.getByText("Saved")).toBeVisible();
});
