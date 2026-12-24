import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
// The phone app's own code, drawn by a browser. This covers behaviour, not the feel of a real handset.
test.use({ baseURL: `http://localhost:${3200 + Number(process.env.E2E_SLOT || 0)}` });

async function signIn(page: Page, phone: string) {
  await page.goto("/");
  await page.getByLabel("Mobile number").fill(phone.slice(3));
  await page.getByRole("button", { name: "Send code" }).click();
  await page.getByLabel("6-digit code").waitFor();
  await page.getByLabel("6-digit code").fill([...readFileSync(`e2e-server-${process.env.E2E_SLOT || 0}.log`, "utf8").matchAll(new RegExp(`code for \\${phone}: (\\d{6})`, "g"))].at(-1)![1]!);
  await page.getByRole("button", { name: "Verify and continue" }).click();
}
test("owner signs in, changes stock, switches language and signs out", async ({ page }) => {
  test.skip(test.info().project.name === "desktop", "Phone sizes only");
  await signIn(page, "+916000000031");
  await expect(page.getByText("New leads today")).toBeVisible();
  await page.screenshot({ path: `e2e-shots/${test.info().project.name}-native-home.png` });
  await page.getByRole("tab", { name: /Stock/ }).click();
  const sw = page.getByRole("switch", { name: /^Sandesh Box/ });
  await expect(sw).toBeChecked();
  const saved = page.waitForResponse((r) => r.url().endsWith("/stock") && r.request().method() === "PUT");
  await sw.click();
  expect((await saved).status()).toBe(200);
  await page.reload(); // the app keeps the person signed in, and reads the change back from the server
  await expect(page.getByRole("switch", { name: /^Sandesh Box/ })).not.toBeChecked();
  await page.screenshot({ path: `e2e-shots/${test.info().project.name}-native-stock.png` });
  const undone = page.waitForResponse((r) => r.url().endsWith("/stock") && r.request().method() === "PUT");
  await page.getByRole("switch", { name: /^Sandesh Box/ }).click(); await undone;
  await page.getByRole("tab", { name: /Settings/ }).click();
  await page.getByRole("radio", { name: "हिन्दी" }).click();
  await expect(page.getByRole("button", { name: "साइन आउट" })).toBeVisible();
  await page.screenshot({ path: `e2e-shots/${test.info().project.name}-native-hindi.png` });
  await page.getByRole("radio", { name: "English" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByLabel("Mobile number")).toBeVisible();
});
test("agency sees client health in the app", async ({ page }) => {
  test.skip(test.info().project.name !== "android", "One phone is enough");
  await signIn(page, "+916000000001");
  await expect(page.getByText("Demo Mishti Bhandar")).toBeVisible();
  await expect(page.getByText(/107%/)).toBeVisible();
});
