import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { ADMIN, OWNER, noSidewaysScroll, signIn } from "./helpers";
// A post from plan to posted: the agency prepares it, the owner opens and approves it, the agency posts it by hand (ORG-03 to ORG-06).
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAEBgIApD5fRAAAAABJRU5ErkJggg==", "base64");
const shot = async (page: import("@playwright/test").Page, name: string) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${test.info().project.name}-${name}.png`, fullPage: true }); };

test("a post goes from plan to posted", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const title = `Test post ${String(Date.now()).slice(-6)}`, site = test.info().project.use.baseURL!;
  await signIn(page, ADMIN); await page.getByRole("link", { name: /Demo Biryani House/ }).first().click(); await page.waitForURL(/tenants\/[0-9a-f-]{36}/);
  await page.goto(`${page.url().split("#")[0]}/content`); await expect(page.getByRole("heading", { name: "Content calendar" })).toBeVisible();
  await page.getByRole("button", { name: "Plan a post" }).click(); await page.getByLabel("What it is about").fill(title); await page.getByLabel("Where it goes").selectOption("instagram"); await page.getByRole("button", { name: "Save", exact: true }).click();
  const card = page.getByTestId("content-piece").filter({ hasText: title }); await expect(card.getByText("Idea", { exact: true })).toBeVisible();

  await card.getByRole("button", { name: "Edit" }).click(); await expect(card.getByText("AI writing is not set up. Write the words yourself.")).toBeVisible();
  // Once the title is in a box, the card is found by that box.
  const editing = page.getByTestId("content-piece").filter({ has: page.getByLabel("Words of the post") });
  await editing.getByLabel("Words of the post").fill("Chicken Biryani, ₹199 today."); await editing.getByRole("button", { name: "Save", exact: true }).click();
  await expect(card.getByText("This price is not a saved price")).toBeVisible(); await expect(card.getByRole("button", { name: "Send to the owner for approval" })).toHaveCount(0); await shot(page, "blocked");
  await card.getByRole("button", { name: "Edit" }).click(); await editing.getByLabel("Photo", { exact: true }).setInputFiles({ name: "pot.png", mimeType: "image/png", buffer: PNG }); await editing.getByLabel("What the photo shows").fill("A pot of biryani"); await editing.getByRole("button", { name: "Add this photo" }).click(); await expect(editing.getByAltText("A pot of biryani")).toBeVisible();
  await editing.getByLabel("Words of the post").fill("Chicken Biryani, ₹280 today."); await editing.getByRole("button", { name: "Save", exact: true }).click(); await expect(card.getByText("This price is not a saved price")).toHaveCount(0);
  await card.getByRole("button", { name: "Edit" }).click(); await expect(editing.getByText("Chicken Biryani: ₹280").first()).toBeVisible(); await noSidewaysScroll(page); await shot(page, "editor"); await editing.getByRole("button", { name: "Cancel", exact: true }).click();
  await card.getByRole("button", { name: "Send to the owner for approval" }).click(); await expect(card.getByText("Waiting for approval")).toBeVisible(); await expect(card.getByRole("button", { name: "Approve" })).toHaveCount(0);

  const c = await browser.newContext({ ...test.info().project.use, baseURL: site }), owner = await c.newPage();
  await signIn(owner, OWNER); await owner.goto("/app/content");
  const theirs = owner.getByTestId("content-piece").filter({ hasText: title }); await expect(theirs.getByRole("button", { name: "Approve" })).toHaveCount(0);
  await theirs.getByRole("button", { name: "Open and read" }).click(); await expect(theirs.getByText("Chicken Biryani, ₹280 today.")).toBeVisible(); await expect(theirs.getByAltText("A pot of biryani")).toBeVisible(); await expect(theirs.getByRole("button", { name: "Approve" })).toBeEnabled();
  await noSidewaysScroll(owner); await shot(owner, "owner"); await theirs.getByRole("button", { name: "Approve" }).click(); await expect(theirs.getByText("Approved, ready to post")).toBeVisible();

  await page.goto("/admin/content"); await page.getByRole("button", { name: /^Ready to post/ }).click(); await expect(page.getByRole("link", { name: title })).toBeVisible(); await noSidewaysScroll(page); await shot(page, "all-clients");
  await page.getByRole("link", { name: title }).click(); await card.getByRole("button", { name: "Open and read" }).click(); await expect(card.getByText(/^Approved by/)).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent("download"), card.getByRole("link", { name: "Download the photo" }).click()]); expect(file.suggestedFilename()).toMatch(/^test-post-\d+\.jpg$/); expect(readFileSync(await file.path()).subarray(0, 2).toString("hex")).toBe("ffd8");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]); await card.getByRole("button", { name: "Copy the words" }).click(); await expect(card.getByRole("button", { name: "Copied" })).toBeVisible(); expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("Chicken Biryani, ₹280 today.");
  await noSidewaysScroll(page); await shot(page, "pack"); await card.getByLabel(/^Link to the post/).fill("https://www.instagram.com/p/sample"); await card.getByRole("button", { name: "I have posted it" }).click();
  await page.getByText(/^Earlier/).click(); await expect(card.getByText("Posted", { exact: true })).toBeVisible(); await c.close();
});
