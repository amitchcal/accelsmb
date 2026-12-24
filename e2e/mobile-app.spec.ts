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
test("owner answers a chat and updates the customer in the app", async ({ page }) => {
  test.skip(test.info().project.name === "desktop", "Phone sizes only");
  const project = test.info().project.name, site = `http://localhost:${3100 + Number(process.env.E2E_SLOT || 0)}`;
  const phone = { android: "9830000081", iphone: "9830000082" }[project]!, visitor = `visitor_${phone}_${"0".repeat(20)}`;
  // A website visitor writes first.
  const html = await (await page.request.get(`${site}/demo-sweets`)).text(), siteId = /siteId\\?":\\?"([0-9a-f-]{36})/.exec(html)![1]!;
  for (const [path, data] of [["chat", { visitor, text: "I want to speak to the owner" }], ["chat/contact", { visitor, phone, name: `App visitor ${phone}`, consent: true }]] as const) expect((await page.request.post(`${site}/api/v1/site/${siteId}/${path}`, { data })).status()).toBe(200);
  await signIn(page, "+916000000031");
  await expect(page.getByText("Chats waiting for you")).toBeVisible();
  await page.getByRole("tab", { name: /Inbox/ }).click();
  await page.getByRole("link", { name: new RegExp(`App visitor ${phone}`) }).click();
  await page.getByRole("button", { name: "Take over chat" }).click();
  await expect(page.getByText("Your team is replying")).toBeVisible();
  await page.getByLabel("Write a reply").fill("The owner here. Tell me."); await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByLabel("Write a reply")).toHaveValue(""); // the box empties only once the server has the reply
  await expect(page.getByText("The owner here. Tell me.").last()).toBeVisible(); // the inbox list behind this screen shows it too
  await page.screenshot({ path: `e2e-shots/${project}-native-chat.png` });
  await page.getByRole("button", { name: "Customers" }).click();
  await page.getByRole("radio", { name: "Booked" }).click();
  await expect(page.getByText("Saved")).toBeVisible();
  await expect(page.getByText("Stopped").first()).toBeVisible(); // follow-ups end once the customer has booked
  await page.screenshot({ path: `e2e-shots/${project}-native-customer.png` });
});
