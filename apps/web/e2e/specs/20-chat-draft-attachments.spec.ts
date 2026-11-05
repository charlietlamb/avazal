import { expect, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  chatSidebar,
  composer,
  message,
  openChat,
  prepareChat,
  sidebarLink,
} from "../chat";

const STAMP = Date.now();
const NOTES = "Notes for the pilot review.";
const FILE_NAME = `pilot-notes-${STAMP}.txt`;

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

const draftChip = (page: Page) =>
  page.getByRole("region").getByTitle(FILE_NAME);

test("a draft keeps its attachments when the composer leaves and comes back", async ({
  page,
}) => {
  await openChat(page);
  await sidebarLink(page, "eng").click();
  const text = `Draft with a file ${STAMP}`;
  const box = composer(page, "Message #eng");
  await box.click();
  await box.pressSequentially(text);
  await page.locator("input[type=file]").setInputFiles({
    name: FILE_NAME,
    mimeType: "text/plain",
    buffer: Buffer.from(NOTES),
  });
  await expect(draftChip(page)).toContainText("27 B", { timeout: 20_000 });

  await sidebarLink(page, "general").click();
  await expect(composer(page, "Message #general")).toBeVisible();
  await expect(draftChip(page)).toHaveCount(0);
  await sidebarLink(page, "eng").click();
  await expect(box).toHaveText(text);
  await expect(draftChip(page)).toContainText("27 B");

  await chatSidebar(page).getByRole("link", { name: "Drafts & sent" }).click();
  await expect(page.getByRole("main")).toContainText(text);
  await sidebarLink(page, "eng").click();
  await expect(draftChip(page)).toContainText("27 B");

  await page.reload();
  await expect(box).toHaveText(text);
  await expect(draftChip(page)).toContainText("27 B");

  await box.click();
  await box.press("Enter");
  await expect(message(page, text)).toContainText(FILE_NAME, {
    timeout: 30_000,
  });
  await expect(draftChip(page)).toHaveCount(0);
  await sidebarLink(page, "general").click();
  await sidebarLink(page, "eng").click();
  await expect(box).toHaveText("");
  await expect(draftChip(page)).toHaveCount(0);
});
