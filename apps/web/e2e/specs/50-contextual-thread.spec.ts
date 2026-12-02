import { expect, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  message,
  openChat,
  prepareChat,
  sidebarLink,
  threadPane,
} from "../chat";
import { layoutSettled } from "../plane-frames";

const main = (page: Page) => page.locator('[data-pane-card="main"]');
const threadText =
  "Looks good. I'll wire the metrics into the dashboard today.";
const tabs = (page: Page) =>
  page.getByRole("navigation", { name: "Open tabs" }).locator("[data-tab-id]");

const goToChannel = async (page: Page, channel: string) => {
  await sidebarLink(page, channel).click();
  await expect(main(page)).toContainText(`Message #${channel}`);
  await layoutSettled(page);
};

const openThread = async (page: Page) => {
  await message(main(page), "Northwind signed page is live")
    .getByRole("link", { name: "3 replies" })
    .click();
  await expect(threadPane(page)).toContainText(threadText);
  await layoutSettled(page);
};

test.use({ storageState: CHAT_STATE });
test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

for (const colorScheme of ["dark", "light"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    test("contextual thread returns through history and sidebar unless closed", async ({
      page,
    }) => {
      await openChat(page);
      await goToChannel(page, "design");
      const tabCount = await tabs(page).count();
      await openThread(page);
      const thread = threadPane(page);
      const draft = thread.getByRole("textbox");
      await draft.fill("Draft saved in the thread");
      await goToChannel(page, "eng");
      await expect(tabs(page)).toHaveCount(tabCount);
      await expect(thread).toHaveCount(0);
      if (colorScheme === "dark") {
        await page.screenshot({
          path: test.info().outputPath("thread-hidden.png"),
        });
      }

      await page.goBack();
      await expect(main(page)).toContainText("Message #design");
      await expect(thread).toContainText(threadText);
      await expect(draft).toContainText("Draft saved in the thread");
      await page.goForward();
      await expect(main(page)).toContainText("Message #eng");
      await expect(thread).toHaveCount(0);

      await goToChannel(page, "design");
      await expect(thread).toContainText(threadText);
      await expect(draft).toContainText("Draft saved in the thread");
      if (colorScheme === "dark") {
        await page.screenshot({
          path: test.info().outputPath("thread-restored.png"),
        });
      }
      await thread.getByRole("button", { name: "Close pane" }).click();
      await goToChannel(page, "eng");
      await goToChannel(page, "design");
      await expect(thread).toHaveCount(0);
    });

    test("Keep open leaves the thread in place across channel navigation", async ({
      page,
    }) => {
      await openChat(page);
      await goToChannel(page, "design");
      await openThread(page);
      const thread = threadPane(page);
      const paneActions = thread.getByRole("button", { name: "Pane actions" });
      await paneActions.click();
      const keep = page.getByRole("menuitem", { name: "Keep open" });
      await expect(keep).toBeVisible();
      if (colorScheme === "light") {
        await page.screenshot({
          path: test.info().outputPath("keep-open-menu.png"),
        });
      }
      await keep.click();
      const before = await thread.boundingBox();
      await goToChannel(page, "eng");
      await expect(thread).toContainText(threadText);
      expect(await thread.boundingBox()).toEqual(before);
      if (colorScheme === "light") {
        await page.screenshot({
          path: test.info().outputPath("thread-kept-open.png"),
        });
      }
      await paneActions.click();
      await expect(keep).toHaveCount(0);
    });
  });
}

test("a contextual thread belongs to its tab, not the channel in other tabs", async ({
  page,
}) => {
  await openChat(page);
  await goToChannel(page, "design");
  await openThread(page);
  await sidebarLink(page, "eng").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Open in new tab" }).click();
  await expect(main(page)).toContainText("Message #eng");
  await expect(threadPane(page)).toHaveCount(0);
  await tabs(page)
    .filter({ has: page.getByText("design", { exact: true }) })
    .locator("[data-tab-link]")
    .click();
  await expect(main(page)).toContainText("Message #design");
  await expect(threadPane(page)).toContainText(threadText);
});
