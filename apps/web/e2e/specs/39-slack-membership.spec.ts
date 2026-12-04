import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE, chatSidebar, prepareChat } from "../chat";
import {
  disconnectSlack,
  linkSlack,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "../slack";

const SLACK = {
  alice: "U0ALICE",
  bob: "U0BOB",
  random: "C0RANDOM",
  sharedJoined: "C0PARTNER",
  sharedUnjoined: "C0OUTSIDE",
} as const;
const STRAIGHT_AWAY_MS = 10_000;
const HEAL_TIMEOUT_MS = 150_000;

interface SidebarPage {
  readonly rows: readonly {
    readonly conversation: {
      readonly externalId: string;
      readonly id: string;
      readonly shared: string;
    };
  }[];
}

interface DirectoryPage {
  readonly channels: readonly {
    readonly conversation: { readonly externalId: string; readonly id: string };
    readonly joined: boolean;
  }[];
}

let workspaceId = "";

const sidebarRow = (page: Page, name: string) =>
  chatSidebar(page).getByRole("link", { name: new RegExp(`^${name}\\b`) });

const call = (page: Page, method: string, path: string, body?: unknown) =>
  page.evaluate(
    async (input) => {
      const response = await fetch(input.path, {
        method: input.method,
        credentials: "include",
        ...(input.body === undefined
          ? {}
          : {
              headers: { "content-type": "application/json" },
              body: JSON.stringify(input.body),
            }),
      });
      return { status: response.status, text: await response.text() };
    },
    { method, path, body }
  );

const sidebarRows = async (page: Page) => {
  const response = await page.request.get(
    `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`
  );
  expect(response.ok()).toBe(true);
  const sidebar: SidebarPage = await response.json();
  return sidebar.rows.map((row) => row.conversation);
};

const sidebarExternalIds = async (page: Page) =>
  (await sidebarRows(page)).map((conversation) => conversation.externalId);

const directoryId = async (page: Page, externalId: string) => {
  const response = await page.request.get(
    `/v1/chat/workspaces/${workspaceId}/conversations`
  );
  expect(response.ok()).toBe(true);
  const directory: DirectoryPage = await response.json();
  const entry = directory.channels.find(
    (channel) => channel.conversation.externalId === externalId
  );
  expect(entry, `directory lists ${externalId}`).toBeDefined();
  return entry?.conversation.id ?? "";
};

const openChat = async (page: Page) => {
  await page.goto(`/w/chat?workspace=${workspaceId}`);
  await expect(sidebarRow(page, "general")).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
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
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  workspaceId = await slackWorkspaceId(page);
  const mode = await call(
    page,
    "PUT",
    `/v1/chat/workspaces/${workspaceId}/import`,
    {
      mode: "all",
    }
  );
  expect(mode.status, mode.text).toBeLessThan(300);
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

test("the sidebar lists joined channels, shared or not, and never unjoined ones", async ({
  page,
}) => {
  await openChat(page);
  await expect(sidebarRow(page, "acme-partner")).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
  await expect(sidebarRow(page, "acme-outside")).toHaveCount(0);
  await expect(sidebarRow(page, "random")).toHaveCount(0);
  const rows = await sidebarRows(page);
  const listed = rows.map((conversation) => conversation.externalId);
  expect(
    rows.find((conversation) => conversation.externalId === SLACK.sharedJoined)
      ?.shared
  ).toBe("external");
  expect(listed).not.toContain(SLACK.sharedUnjoined);
  expect(listed).not.toContain(SLACK.random);
});

test("browsing channels stores unjoined ones without adding them to the sidebar", async ({
  page,
}) => {
  await openChat(page);
  await directoryId(page, SLACK.sharedUnjoined);
  await directoryId(page, SLACK.random);
  await page.reload();
  await expect(sidebarRow(page, "general")).toBeVisible();
  await expect(sidebarRow(page, "acme-outside")).toHaveCount(0);
  await expect(sidebarRow(page, "random")).toHaveCount(0);
  expect(await sidebarExternalIds(page)).not.toContain(SLACK.sharedUnjoined);
});

test("an unjoined public channel opens as a read-only preview and joining adds it straight away", async ({
  page,
}) => {
  await openChat(page);
  const randomId = await directoryId(page, SLACK.random);
  const enabled = await call(
    page,
    "PUT",
    `/v1/chat/workspaces/${workspaceId}/import/${randomId}`,
    { enabled: true }
  );
  expect(enabled.status, enabled.text).toBeLessThan(300);
  await page.goto(`/w/chat?workspace=${workspaceId}&conversation=${randomId}`);
  await expect(page.getByText("You haven't joined #random")).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
  await expect(sidebarRow(page, "random")).toHaveCount(0);

  await page.getByRole("button", { name: "Join channel" }).click();
  await expect(sidebarRow(page, "random")).toBeVisible({
    timeout: STRAIGHT_AWAY_MS,
  });
});

test("joining a shared channel adds it straight away and leaving removes it straight away", async ({
  page,
}) => {
  await openChat(page);
  const outsideId = await directoryId(page, SLACK.sharedUnjoined);
  const joined = await call(
    page,
    "POST",
    `/v1/chat/conversations/${outsideId}/join`
  );
  expect(joined.status, joined.text).toBeLessThan(300);
  await expect(sidebarRow(page, "acme-outside")).toBeVisible({
    timeout: STRAIGHT_AWAY_MS,
  });

  const left = await call(
    page,
    "POST",
    `/v1/chat/conversations/${outsideId}/leave`
  );
  expect(left.status, left.text).toBeLessThan(300);
  await expect(sidebarRow(page, "acme-outside")).toHaveCount(0, {
    timeout: STRAIGHT_AWAY_MS,
  });
});

test("a shared channel left in Slack with no event drops off the sidebar without reconnecting", async ({
  page,
}) => {
  test.setTimeout(HEAL_TIMEOUT_MS + SYNC_TIMEOUT_MS);
  await slackControl("/post", {
    channel: SLACK.sharedJoined,
    user: SLACK.bob,
    text: "Contract renewal is next week",
  });
  await openChat(page);
  await expect(sidebarRow(page, "acme-partner")).toBeVisible();
  await slackControl("/leave", {
    channel: SLACK.sharedJoined,
    user: SLACK.alice,
    silent: true,
  });

  await expect
    .poll(() => sidebarExternalIds(page), {
      timeout: HEAL_TIMEOUT_MS,
      intervals: [5000],
    })
    .not.toContain(SLACK.sharedJoined);
  await page.reload();
  await expect(sidebarRow(page, "general")).toBeVisible();
  await expect(sidebarRow(page, "acme-partner")).toHaveCount(0);
});
