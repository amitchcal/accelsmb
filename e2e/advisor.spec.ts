import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { noSidewaysScroll, signIn } from "./helpers";
// FIN-01 to FIN-05: whole jobs done by an owner, on the website and in the phone app.
const OWNER = "+916000000111", STAFF = "+916000000115", slot = Number(process.env.E2E_SLOT || 0);
test.describe.configure({ timeout: 90_000 });
const shot = async (page: Page, name: string) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${test.info().project.name}-${name}.png`, fullPage: true }); };
const inDays = (n: number) => new Date(Date.now() + 5.5 * 3.6e6 + n * 8.64e7).toISOString().slice(0, 10);

test("an owner sets products, notes a policy, marks a date done and moves an application", async ({ page }) => {
  test.skip(test.info().project.name === "android", "same width as iPhone");
  const tag = `${test.info().project.name}${String(Date.now()).slice(-4)}`; await signIn(page, OWNER);
  await page.goto("/app/products"); const travel = page.getByRole("switch", { name: "Travel insurance" }), was = await travel.getAttribute("aria-checked"); await travel.click(); await expect(page.getByText("Saved")).toBeVisible(); await expect(travel).not.toHaveAttribute("aria-checked", was!); await noSidewaysScroll(page); await shot(page, "products");
  await page.goto("/app/families"); await page.getByRole("button", { name: "Add a product held" }).click(); await page.getByLabel("Search name or number").fill("Sample Asha"); await page.getByLabel("Customer", { exact: true }).selectOption({ index: 1 }); await page.getByLabel(/^Family member/).fill("Daughter");
  await page.getByLabel("Kind of product").selectOption("insurance"); await page.getByLabel("Product", { exact: true }).fill(`Child plan ${tag}`); await page.getByLabel(/^Last 4/).fill("8812"); await page.getByLabel("Amount (₹)").fill("12000"); await page.getByLabel("Next date").fill(inDays(6)); await page.getByRole("button", { name: "Add a product held" }).last().click();
  await expect(page.getByText(`Child plan ${tag}`)).toBeVisible(); await expect(page.getByText("Daughter").first()).toBeVisible(); await noSidewaysScroll(page); await shot(page, "families");
  await page.goto("/app/dues"); await expect(page.getByRole("heading", { name: "Next 7 days" })).toBeVisible(); await shot(page, "dues"); await page.getByRole("button", { name: `Done: Child plan ${tag}, Sample Asha` }).click(); await expect(page.getByText(`Child plan ${tag}`)).toHaveCount(0); await noSidewaysScroll(page);
  await page.goto("/app/applications"); await expect(page.getByText("Papers still missing: 2").first()).toBeVisible(); const card = page.getByRole("listitem").filter({ hasText: "KYC for mutual funds" }); await card.getByLabel("Stage").selectOption("review"); await expect(page.getByText("Saved")).toBeVisible(); await noSidewaysScroll(page); await shot(page, "applications");
  await page.goto("/app/families"); await page.getByRole("link", { name: "Sample Asha" }).click(); await page.waitForURL(/customers\/[0-9a-f-]{36}/); await expect(page.getByRole("heading", { name: "Customers and families" })).toBeVisible(); await expect(page.getByText("Rohan (son)")).toBeVisible(); await noSidewaysScroll(page); await shot(page, "customer");
});
test("the front desk sees applications but not what families hold", async ({ page }) => {
  test.skip(test.info().project.name !== "iphone", "one is enough"); await signIn(page, STAFF); await expect(page.getByText("₹")).toHaveCount(0); await shot(page, "staff");
  await page.goto("/app/applications"); await expect(page.getByRole("heading", { name: "Application tracker" })).toBeVisible(); for (const p of ["families", "dues", "products"]) expect((await page.goto(`/app/${p}`))!.status(), p).toBe(404);
});
test("a visitor reads the registrations and is passed to a person for advice", async ({ page }) => {
  test.skip(test.info().project.name === "android", "same width as iPhone"); await page.goto("/demo-finance"); await expect(page.getByText("AMFI-registered Mutual Fund Distributor, ARN: ARN-000000 (sample)")).toBeVisible(); await expect(page.getByText(/subject to market risks/)).toBeVisible(); await expect(page.getByText("Ask for price")).toHaveCount(0); await expect(page.getByText("Personal loan")).toHaveCount(0); await shot(page, "website");
  await page.getByRole("button", { name: "Chat with us" }).click(); await page.getByLabel("Type your message").fill("Which fund should I buy?"); await page.getByRole("button", { name: "Send", exact: true }).last().click(); await expect(page.getByText("That is a question for a person, not for me.")).toBeVisible({ timeout: 20_000 }); await shot(page, "chat");
});
test("the phone app does the same jobs", async ({ page }) => {
  test.skip(test.info().project.name !== "iphone", "one phone is enough"); const name = `App policy ${String(Date.now()).slice(-4)}`, app = `http://localhost:${3200 + slot}`;
  await page.goto(app); await page.getByLabel("Mobile number").fill(OWNER.slice(3)); await page.getByRole("button", { name: "Send code" }).click(); await page.getByLabel("6-digit code").waitFor();
  await page.getByLabel("6-digit code").fill([...readFileSync(`e2e-server-${slot}.log`, "utf8").matchAll(new RegExp(`code for \\${OWNER}: (\\d{6})`, "g"))].at(-1)![1]!); await page.getByRole("button", { name: "Verify and continue" }).click(); await expect(page.getByText("Waiting for you", { exact: true })).toBeVisible(); await expect(page.getByText("Out of stock")).toHaveCount(0); await shot(page, "app-home");
  await page.goto(`${app}/tool/families`); await page.getByRole("button", { name: "Add a product held" }).click(); await page.getByLabel("Search name or number").last().fill("Sample Bimal"); await page.getByRole("radio", { name: "Sample Bimal" }).click(); await page.getByRole("radio", { name: "Insurance", exact: true }).click(); await page.getByLabel("Product", { exact: true }).fill(name);
  await page.getByLabel("Next date").fill(inDays(5).split("-").reverse().join("/")); await page.getByRole("button", { name: "Add a product held" }).last().click(); await expect(page.getByText(name)).toBeVisible(); await shot(page, "app-families");
  await page.goto(`${app}/tool/dues`); await expect(page.getByText(name)).toBeVisible(); await shot(page, "app-dues");
  await page.goto(`${app}/tool/applications`); await page.getByRole("switch", { name: "GST returns" }).click(); await expect(page.getByText("Papers still missing: 1")).toBeVisible(); await shot(page, "app-applications"); await page.goto(`${app}/tool/products`); await expect(page.getByText("Loans", { exact: true })).toBeVisible(); await shot(page, "app-products");
});
