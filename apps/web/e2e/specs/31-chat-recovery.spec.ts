import { expect, test } from "@playwright/test";
import { CHAT_STATE, prepareChat } from "../chat";

const RETRY = /try again|retry/i;
const cases = [
  { name: "Threads", path: "/chat?tab=threads", endpoint: "/threads" },
  { name: "Drafts", path: "/chat?view=drafts", endpoint: "/drafts" },
  {
    name: "Scheduled",
    path: "/chat?view=drafts&box=scheduled",
    endpoint: "/scheduled",
  },
  { name: "Sent", path: "/chat?view=drafts&box=sent", endpoint: "/sent" },
  { name: "Later", path: "/chat?view=later", endpoint: "/later" },
  { name: "People", path: "/chat?view=directory", endpoint: "/members" },
  {
    name: "Channels",
    path: "/chat?view=directory&dir=channels",
    endpoint: "/conversations",
  },
  {
    name: "Groups",
    path: "/chat?view=directory&dir=groups",
    endpoint: "/usergroups",
  },
];

test.use({ storageState: CHAT_STATE });
test.beforeAll(async ({ browser }) => prepareChat(browser));
for (const scenario of cases) {
  test(`${scenario.name} recovers after its initial request fails`, async ({
    page,
  }) => {
    const matches = (url: URL) =>
      url.pathname.startsWith("/v1/chat/") &&
      url.pathname.endsWith(scenario.endpoint);
    await page.route(matches, (route) => route.abort());
    await page.goto(scenario.path);
    const main = page.getByRole("main");
    await expect(main.getByText("Couldn't load this view")).toBeVisible({
      timeout: 20_000,
    });
    await expect(main.locator("[aria-busy=true]")).toHaveCount(0);
    if (scenario.name === "Threads") {
      await expect(
        page.getByText("Couldn't load threads", { exact: true })
      ).toBeVisible();
      await expect(page.locator("[data-activity-skeleton]")).toHaveCount(0);
      await page.screenshot({
        path: test.info().outputPath("threads-failed.png"),
      });
    }
    await page.unroute(matches);
    await main.getByRole("button", { name: RETRY }).click();
    await expect(main.getByText("Couldn't load this view")).toHaveCount(0);
    await expect(main.locator("[data-skeleton]")).toHaveCount(0);
    if (scenario.name === "Threads") {
      await expect(
        page.getByRole("navigation", { name: "Followed threads" })
      ).toBeVisible();
      await expect(
        page.getByText("Couldn't load threads", { exact: true })
      ).toHaveCount(0);
      await page.screenshot({
        path: test.info().outputPath("threads-recovered.png"),
      });
    }
  });
}

test("Notifications recovers after its sidebar request fails", async ({
  page,
}) => {
  const matches = (url: URL) => url.pathname === "/v1/chat/sidebar";
  await page.route(matches, (route) => route.abort());
  await page.goto("/chat");
  const sidebar = page.locator("[data-design=chat-sidebar]");
  await expect(
    sidebar.getByText("Couldn't load notifications", { exact: true })
  ).toBeVisible({ timeout: 30_000 });
  await expect(sidebar.locator("[data-activity-skeleton]")).toHaveCount(0);
  await page.screenshot({
    path: test.info().outputPath("notifications-failed.png"),
  });
  await page.unroute(matches);
  await sidebar.getByRole("button", { name: RETRY }).click();
  await expect(
    sidebar.getByRole("navigation", { name: "Notifications conversations" })
  ).toBeVisible();
  await expect(
    sidebar.getByText("Couldn't load notifications", { exact: true })
  ).toHaveCount(0);
  await expect(page.getByRole("article").first()).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("notifications-recovered.png"),
  });
});
