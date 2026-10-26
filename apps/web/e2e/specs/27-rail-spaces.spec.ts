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
  path: /\/calendar(\?.*)?$/,
  shown: (page) =>
    expect(page.locator("[data-design=calendar-sidebar]")).toBeVisible(),
};

const connectedChat: Space = {
  label: "Chat",
  path: /\/chat(\?.*)?$/,
  shown: (page) => expect(chatSidebar(page)).toBeVisible(),
};

const unconnectedChat: Space = {
  ...connectedChat,
  shown: (page) =>
    expect(
      page.getByRole("heading", { name: "Connect your Slack workspace" })
    ).toBeVisible(),
};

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
  await page.goto("/");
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

  test("the rail switches Mail, Chat, Calendar and back to Mail", async ({
    page,
  }) => {
    await clickThrough(page, connectedChat);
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
