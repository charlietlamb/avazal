import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE, chatSidebar, prepareChat } from "../chat";

interface Space {
  readonly label: string;
  readonly path: RegExp;
  readonly shown: (page: Page) => Promise<void>;
}

const MAIL: Space = {
  label: "Email",
  path: /\/(inbox)?(\?.*)?$/,
  shown: (page) => expect(page.locator("[data-design=sidebar]")).toBeVisible(),
};

const CALENDAR: Space = {
  label: "Calendar",
  path: /\/w\/calendar(\?.*)?$/,
  shown: (page) =>
    expect(page.locator("[data-design=calendar-sidebar]")).toBeVisible(),
};

const connectedChat: Space = {
  label: "Home",
  path: /\/w\/chat(\?.*)?$/,
  shown: (page) => expect(chatSidebar(page)).toBeVisible(),
};

const unconnectedChat: Space = {
  ...connectedChat,
  shown: (page) =>
    expect(
      page.getByRole("heading", { name: "Chat", exact: true })
    ).toBeVisible(),
};

const APPEARANCE_PATH = /\/w\/settings\/appearance$/;

const rail = (page: Page) => page.getByRole("navigation", { name: "Apps" });

const expectSpace = async (page: Page, space: Space) => {
  await expect(page).toHaveURL(space.path);
  await expect(
    rail(page).getByRole("link", { name: space.label })
  ).toHaveAttribute("aria-current", "page");
  await space.shown(page);
};

const tour = (chat: Space): readonly Space[] => [chat, CALENDAR, MAIL];

const clickThrough = async (page: Page, chat: Space) => {
  await page.goto("/w");
  await expectSpace(page, MAIL);
  for (const space of tour(chat)) {
    await rail(page).getByRole("link", { name: space.label }).click();
    await expectSpace(page, space);
  }
};

test.describe("with Slack connected", () => {
  test.use({ storageState: CHAT_STATE });

  test.beforeAll(async ({ browser }) => {
    await prepareChat(browser);
  });

  test("the rail switches Mail, Home, Calendar and back to Mail", async ({
    page,
  }) => {
    await clickThrough(page, connectedChat);
  });

  test("⌘1 and ⌘2 are left to the browser on web", async ({ page }) => {
    await page.goto("/w/settings/appearance");
    await expect(
      page.getByRole("heading", { name: "Appearance" })
    ).toBeVisible();
    await page.keyboard.press("Meta+1");
    await page.keyboard.press("Meta+2");
    await expect(page).toHaveURL(APPEARANCE_PATH);
    await rail(page).getByRole("link", { name: "Home" }).click();
    await expectSpace(page, connectedChat);
    await page.keyboard.press("Meta+2");
    await expectSpace(page, connectedChat);
  });
});

test.describe("without Slack", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/v1/chat/workspaces", (route) =>
      route.fulfill({ json: [] })
    );
    await page.route("**/v1/chat/providers", (route) =>
      route.fulfill({ json: { connectable: ["slack"] } })
    );
  });

  test("the rail shows the Slack connect state instead of bouncing", async ({
    page,
  }) => {
    await clickThrough(page, unconnectedChat);
  });
});
