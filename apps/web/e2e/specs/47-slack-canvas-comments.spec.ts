import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE, prepareChat } from "../chat";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "../slack";

interface SidebarPage {
  readonly rows: readonly {
    readonly conversation: {
      readonly externalId: string;
      readonly id: string;
    };
  }[];
}

interface FakeThread {
  readonly block: string;
  readonly replies: readonly { readonly text: string; readonly user: string }[];
}

const CHANNEL = "C0PILOT";
const TITLE = "Pilot plan";
const GOAL = "Six weeks to a paid pilot.";
const PRICE = "Seats start at forty a month.";
const RISK = "Legal review could slip a week.";
const LAUNCH = "Launch with three design partners.";

let canvasId = "";
let workspaceId = "";
let channelId = "";

const threads = () =>
  slackControl<readonly FakeThread[]>(`/canvas-comments?canvas=${canvasId}`);

const block = (page: Page, text: string) =>
  page
    .getByRole("textbox", { name: "Document editor" })
    .getByText(text, { exact: true });

const pane = (page: Page) =>
  page.getByRole("complementary", { name: "Canvas comments" });

const paneCard = (page: Page) =>
  page.locator("[data-pane-card]", { has: pane(page) });

const marker = (page: Page, count: number) =>
  page.getByRole("button", {
    name: `${count} ${count === 1 ? "comment" : "comments"}`,
  });

const openCanvas = async (page: Page) => {
  await page.goto(`/chat?workspace=${workspaceId}&conversation=${channelId}`);
  await page
    .getByRole("navigation", { name: "Conversation tabs" })
    .getByRole("link", { name: TITLE, exact: true })
    .click({ timeout: SYNC_TIMEOUT_MS });
  await expect(block(page, GOAL)).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
};

const comment = async (page: Page, text: string) => {
  const composer = pane(page).getByRole("textbox");
  await composer.click();
  await composer.pressSequentially(text);
  await page.keyboard.press("Enter");
};

test.use({ storageState: CHAT_STATE });
test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  await disconnectSlack(browser);
  await prepareChat(browser);
  await slackControl("/conversation", {
    id: CHANNEL,
    kind: "public_channel",
    name: "pilot",
    members: [SLACK.alice, SLACK.bob],
  });
  const created = await slackControl<{ readonly id: string }>("/canvas", {
    title: TITLE,
    html: `<h1>${TITLE}</h1><p>${GOAL}</p><p>${PRICE}</p><p>${RISK}</p><p>${LAUNCH}</p>`,
    markdown: [GOAL, PRICE, RISK, LAUNCH].join("\n\n"),
    user: SLACK.alice,
    comments: [
      { block: PRICE, user: SLACK.bob, text: "Is forty per seat final?" },
    ],
  });
  canvasId = created.id;
  await slackControl("/tab", {
    channel: CHANNEL,
    type: "canvas",
    fileId: canvasId,
    label: "",
  });
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  workspaceId = await slackWorkspaceId(page);
  const imported = await page.request.put(
    `/v1/chat/workspaces/${workspaceId}/import`,
    { data: { mode: "all" } }
  );
  expect(imported.status()).toBeLessThan(300);
  await expect(async () => {
    const response = await page.request.get(
      `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`
    );
    const sidebar: SidebarPage = await response.json();
    channelId =
      sidebar.rows.find((row) => row.conversation.externalId === CHANNEL)
        ?.conversation.id ?? "";
    expect(channelId).not.toBe("");
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

test("a Slack comment thread sits beside its block and takes replies that land in Slack", async ({
  page,
}) => {
  await openCanvas(page);
  await marker(page, 1).click({ timeout: SYNC_TIMEOUT_MS });
  await expect(pane(page)).toContainText(PRICE);
  await expect(pane(page)).toContainText("Is forty per seat final?");
  await comment(page, "Yes, through Q3.");
  await expect(pane(page)).toContainText("Yes, through Q3.");
  await expect
    .poll(async () => (await threads()).map(({ replies }) => replies.length), {
      timeout: SYNC_TIMEOUT_MS,
    })
    .toEqual([2]);
  await expect(marker(page, 2)).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
});

test("Add comment on a block starts its thread inline and in Slack", async ({
  page,
}) => {
  await openCanvas(page);
  await block(page, RISK).hover();
  await page.getByRole("button", { name: "Add comment" }).click();
  await expect(pane(page)).toContainText("New comment");
  await expect(paneCard(page)).toHaveCount(1);
  await expect(
    paneCard(page).getByRole("textbox", { name: "Document editor" })
  ).toHaveCount(0);
  await expect(page.locator("[data-pane-card]")).toHaveCount(2);
  await expect(pane(page).locator("blockquote")).toHaveCount(0);
  await expect(pane(page)).not.toContainText(RISK);
  await comment(page, "Can legal start this week?");
  await expect(pane(page)).toContainText("Thread");
  await expect(pane(page)).toContainText("Can legal start this week?");
  await expect
    .poll(
      async () =>
        (await threads()).map(({ block, replies }) => [
          block,
          replies.map(({ text }) => text),
        ]),
      { timeout: SYNC_TIMEOUT_MS }
    )
    .toContainEqual([RISK, ["Can legal start this week?"]]);
  await expect(marker(page, 1)).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  await page.getByRole("button", { name: "All comments" }).click();
  await expect(pane(page).locator("[data-canvas-comment-thread]")).toHaveCount(
    2
  );
  await pane(page).getByRole("heading", { name: "Comments" }).click();
  await page.keyboard.press("Escape");
  await expect(pane(page)).toHaveCount(0);
  await expect(page.locator("[data-pane-card]")).toHaveCount(1);
  await expect(block(page, RISK)).toBeVisible();
});

test("comments started in Slack appear beside the block after a reload", async ({
  page,
}) => {
  await slackControl("/canvas-comment", {
    canvasId,
    block: GOAL,
    user: SLACK.bob,
    text: "Six or eight?",
  });
  await openCanvas(page);
  await expect(page.locator("[data-canvas-comment-marker]")).toHaveCount(3, {
    timeout: SYNC_TIMEOUT_MS,
  });
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`canvas comments render cleanly (${colorScheme})`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 1440, height: 900 });
    await openCanvas(page);
    await marker(page, 2).click({ timeout: SYNC_TIMEOUT_MS });
    await expect(pane(page)).toContainText("Yes, through Q3.");
    await block(page, GOAL).hover();
    await page.screenshot({
      path: info.outputPath(`canvas-comments-${colorScheme}.png`),
    });
    await block(page, LAUNCH).hover();
    await page.getByRole("button", { name: "Add comment" }).hover();
    await page.screenshot({
      path: info.outputPath(`canvas-add-comment-${colorScheme}.png`),
    });
    await page.getByRole("button", { name: "Add comment" }).click();
    await expect(pane(page)).toContainText("New comment");
    await page.mouse.move(0, 0);
    await page.screenshot({
      path: info.outputPath(`canvas-new-comment-${colorScheme}.png`),
    });
  });
}
