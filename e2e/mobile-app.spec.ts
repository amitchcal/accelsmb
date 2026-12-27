import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { openAllDay } from "./helpers";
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
  await expect(page.getByText(/^(Waiting for you|Your work now)$/)).toBeVisible();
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
  const html = await (await page.request.get(`${site}/demo-restaurant`)).text(), siteId = /siteId\\?":\\?"([0-9a-f-]{36})/.exec(html)![1]!;
  for (const [path, data] of [["chat", { visitor, text: "I want to speak to the owner" }], ["chat/contact", { visitor, phone, name: `App visitor ${phone}`, consent: true }]] as const) expect((await page.request.post(`${site}/api/v1/site/${siteId}/${path}`, { data })).status()).toBe(200);
  await signIn(page, "+916000000041");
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
test("an order rings in the app, is accepted, prepared and given to a rider", async ({ page, browser }) => {
  test.setTimeout(90_000);
  test.skip(test.info().project.name === "desktop", "Phone sizes only");
  const project = test.info().project.name, site = `http://localhost:${3100 + Number(process.env.E2E_SLOT || 0)}`, post = async (path: string, data: object) => { const r = await page.request.post(`${site}/api/v1/${path}`, { data }); expect(r.status(), await r.text()).toBe(200); return r.json(); };
  await openAllDay(browser);
  const html = await (await page.request.get(`${site}/demo-biryani`)).text(), id = /siteId\\?":\\?"([0-9a-f-]{36})/.exec(html)![1]!;
  await signIn(page, "+916000000011");
  await expect(page.getByText(/^(Waiting for you|Your work now)$/)).toBeVisible();
  // A customer orders and pays (practice payment) while the app is open.
  const item = ((await (await page.request.get(`/api/v1/tenants/${id}/catalog`, { headers: { authorization: `Bearer ${await page.evaluate(() => sessionStorage.getItem("accelsmb.token"))}` } })).json()) as { id: string; name: string }[]).find((i) => i.name === "Mutton Biryani")!;
  const phone = { android: "9830000091", iphone: "9830000092" }[project]!, name = `App order ${project} ${test.info().repeatEachIndex}`;
  const basket = { items: [{ id: item.id, qty: 1 }], fulfilment: "delivery", place: { lat: 22.56, lng: 88.36 } }, quote = (await post(`site/${id}/quote`, basket)) as { totalPaise: number };
  const placed = (await post(`site/${id}/orders`, { ...basket, key: `e2e-${project}-${test.info().repeatEachIndex}-${"k".repeat(20)}`, address: "5 Sample Lane", name, phone, payment: "prepaid", expectedTotalPaise: quote.totalPaise })) as { token: string };
  await post(`site/${id}/orders/practice-pay`, { token: placed.token });
  await page.getByRole("link", { name: /New orders waiting/ }).first().click({ timeout: 15_000 });
  const card = page.getByRole("link", { name: new RegExp(name) }); await expect(card).toBeVisible(); await page.screenshot({ path: `e2e-shots/${project}-native-orders.png` });
  await card.click();
  await expect(page.getByText("History")).toBeVisible(); // the order page now covers the list, which has its own Accept button
  for (const step of ["Accept", "Start preparing", "Mark as ready"]) await page.getByRole("button", { name: step, exact: true }).last().click();
  await page.getByRole("button", { name: "Sample Rider" }).click();
  await expect(page.getByRole("button", { name: "Send the link to the rider on WhatsApp" })).toBeVisible(); await page.screenshot({ path: `e2e-shots/${project}-native-order.png` });
});
