import { expect, test } from "@playwright/test";
import {
  CHAT_STATE,
  composer,
  openChat,
  prepareChat,
  sidebarLink,
} from "../chat";

const FILES_PANEL = /panel=files/;

test.use({ storageState: CHAT_STATE });
test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

test("channel tabs step with h and l, and with mod+alt+brackets while typing", async ({
  page,
}, info) => {
  await openChat(page);
  await sidebarLink(page, "general").click();
  const box = composer(page, "Message #general");
  await expect(box).toBeVisible();

  await box.click();
  await page.keyboard.press("ControlOrMeta+Alt+BracketRight");
  await expect(page).toHaveURL(FILES_PANEL);
  await expect(box).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("files-tab.png") });

  await page.keyboard.press("ControlOrMeta+Alt+BracketLeft");
  await expect(page).not.toHaveURL(FILES_PANEL);
  await expect(box).toBeFocused();
  await page.screenshot({ path: info.outputPath("messages-tab.png") });

  await page.keyboard.press("ControlOrMeta+Alt+BracketLeft");
  await expect(page).toHaveURL(FILES_PANEL);

  await page.keyboard.press("h");
  await expect(page).not.toHaveURL(FILES_PANEL);
  await box.blur();
  await page.keyboard.press("l");
  await expect(page).toHaveURL(FILES_PANEL);
});
