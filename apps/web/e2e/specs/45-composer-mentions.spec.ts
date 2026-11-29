import { expect, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  composer,
  message,
  openChat,
  prepareChat,
  sidebarLink,
} from "../chat";

const PASTED = "@Maya gonna ship this for ";

test.use({
  storageState: CHAT_STATE,
  permissions: ["clipboard-read", "clipboard-write"],
});

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

const openChannel = async (page: Page, name: string) => {
  await openChat(page);
  await sidebarLink(page, name).click();
  const input = composer(page, `Message #${name}`);
  await expect(input).toBeVisible();
  return input;
};

const people = (page: Page) => page.getByRole("listbox").getByRole("option");

test("@ leads with channel members who spoke, and @k prefers a first name over an external last name", async ({
  page,
}, testInfo) => {
  const input = await openChannel(page, "leadership");
  await input.click();
  await page.keyboard.type("@");
  const names = people(page);
  await expect(names.first()).toContainText("Tom Becker");
  await page.screenshot({ path: testInfo.outputPath("mention-order.png") });
  const order = await names.allInnerTexts();
  const at = (name: string) => order.findIndex((label) => label.includes(name));
  expect(at("Sarah")).toBeLessThan(3);
  expect(at("Charlie")).toBeLessThan(3);
  expect(at("Maya")).toBeGreaterThan(at("Charlie"));
  await page.keyboard.type("k");
  await expect(names.first()).toContainText("Sarah Kim");
  await expect(names.filter({ hasText: "Noor Khalil" })).toBeVisible();
});

test("a pasted @name links the person like Slack", async ({
  page,
}, testInfo) => {
  const input = await openChannel(page, "customers");
  await input.click();
  await page.evaluate((text) => navigator.clipboard.writeText(text), PASTED);
  await page.keyboard.press("ControlOrMeta+V");
  const token = input.locator("[data-token=MemberMention][data-value=U0MAYA]");
  await expect(token).toHaveText("@Maya Chen");
  await expect(input).toContainText("gonna ship this for");
  await page.screenshot({ path: testInfo.outputPath("pasted-mention.png") });
  await page.keyboard.type("Friday");
  await page.keyboard.press("Enter");
  const sent = message(page, "gonna ship this for Friday");
  await expect(sent.getByRole("link", { name: "@Maya" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("sent-mention.png") });
});
