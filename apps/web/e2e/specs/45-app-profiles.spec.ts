import { expect, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  message,
  openChat,
  prepareChat,
  sidebarLink,
} from "../chat";

const HYDRATED_MS = 1000;
const PULL_REQUEST = "Pull request opened: #482";
const ALERT = "Resolved: server RevenueCat sync";
const DEPLOY_WINDOW = "Deploy window moves to 11:00";

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

const profile = (page: Page) =>
  page.getByRole("complementary", { name: "Profile" });

const openEng = async (page: Page) => {
  await openChat(page);
  await sidebarLink(page, "eng").click();
  await expect(message(page, PULL_REQUEST)).toBeVisible();
  await page.waitForTimeout(HYDRATED_MS);
};

const expectAppProfile = async (page: Page, id: string, name: string) => {
  await expect(page).toHaveURL(new RegExp(`profile=${id}`));
  const pane = profile(page);
  await expect(pane.getByText(name, { exact: true })).toBeVisible();
  await expect(pane.getByText("APP", { exact: true })).toBeVisible();
  await expect(pane.getByRole("button", { name: "Message" })).toHaveCount(0);
  await expect(pane.getByRole("alert")).toHaveCount(0);
};

test("an app's name opens its bot user's profile", async ({ page }) => {
  await openEng(page);
  await message(page, PULL_REQUEST)
    .getByRole("link", { name: "GitHub", exact: true })
    .click();
  await expectAppProfile(page, "U0GITHUB", "GitHub");
});

test("an app's avatar opens its profile", async ({ page }) => {
  await openEng(page);
  await message(page, PULL_REQUEST)
    .getByRole("link", { name: "Open GitHub's profile" })
    .click();
  await expectAppProfile(page, "U0GITHUB", "GitHub");
});

test("an app without a bot user opens a profile from its messages", async ({
  page,
}) => {
  await openEng(page);
  await message(page, ALERT)
    .getByRole("link", { name: "Sazabi", exact: true })
    .click();
  await expectAppProfile(page, "A0SAZABI", "Sazabi");
  await page.reload();
  await expectAppProfile(page, "A0SAZABI", "Sazabi");
});

test("a mention of an app opens its profile", async ({ page }) => {
  await page.route("**/v1/chat/conversations/*/messages*", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    const messages = body.messages.map(
      (entry: { content: { blocks: unknown[] } }) =>
        JSON.stringify(entry).includes(DEPLOY_WINDOW)
          ? {
              ...entry,
              content: {
                ...entry.content,
                blocks: [
                  {
                    _tag: "Section",
                    inlines: [
                      { _tag: "Text", text: `${DEPLOY_WINDOW}, ask ` },
                      { _tag: "MemberMention", memberId: "U0GITHUB" },
                    ],
                  },
                ],
              },
            }
          : entry
    );
    await route.fulfill({ response, json: { ...body, messages } });
  });
  await openEng(page);
  await message(page, DEPLOY_WINDOW)
    .getByRole("link", { name: "@GitHub" })
    .click();
  await expectAppProfile(page, "U0GITHUB", "GitHub");
});

test("a removed app says so and offers no message", async ({ page }) => {
  await page.route(
    "**/v1/chat/workspaces/*/members/U0GITHUB",
    async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      await route.fulfill({
        response,
        json: { ...body, member: { ...body.member, deleted: true } },
      });
    }
  );
  await openEng(page);
  await message(page, PULL_REQUEST)
    .getByRole("link", { name: "GitHub", exact: true })
    .click();
  await expectAppProfile(page, "U0GITHUB", "GitHub");
  await expect(profile(page).locator("[data-profile-badges]")).toContainText(
    "Removed app"
  );
});
