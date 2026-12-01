import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE, prepareChat, threadPane } from "../chat";
import { themedShots } from "../share";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "../slack";
import { toasts } from "../support";

const DM = "D0ALICEBOB";
const SHOWN_WITHIN_MS = 5000;
const STREAM_OPEN_MS = 1000;
const REPLY_TITLE = / replied in #general$/;
const TAB_DMS = 5;

interface ShownWindow {
  __opened?: { readonly body: string; readonly open: () => void }[];
  __shown?: { readonly body: string; readonly title: string }[];
}

test.use({ storageState: CHAT_STATE });
test.describe.configure({ mode: "serial", timeout: 180_000 });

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
  const workspaceId = await slackWorkspaceId(page);
  expect(
    await page.evaluate(
      async (id) =>
        (
          await fetch(`/v1/chat/workspaces/${id}/import`, {
            method: "PUT",
            credentials: "include",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ mode: "all" }),
          })
        ).status,
      workspaceId
    )
  ).toBe(204);
  await expect
    .poll(
      async () => {
        const response = await page.request.get(
          `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`
        );
        return response.ok() && (await response.text()).includes(DM);
      },
      { timeout: SYNC_TIMEOUT_MS }
    )
    .toBe(true);
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

const recorder = (initial: string) => {
  const store = window as ShownWindow;
  store.__shown = [];
  store.__opened = [];
  let permission = initial as NotificationPermission;
  class Recorded extends window.Notification {
    static override get permission(): NotificationPermission {
      return permission;
    }
    static override requestPermission() {
      permission = "granted";
      return Promise.resolve(permission);
    }
    constructor(title: string, options?: NotificationOptions) {
      super(title, options);
      const body = options?.body ?? "";
      store.__shown?.push({ title, body });
      store.__opened?.push({
        body,
        open: () => this.onclick?.(new Event("click")),
      });
    }
  }
  Object.defineProperty(window, "Notification", { value: Recorded });
};

const openApp = async (page: Page) => {
  await page.goto("/");
  await expect(page.locator("[data-design=sidebar]")).toBeVisible();
};

const recordNotifications = async (
  page: Page,
  permission: NotificationPermission = "granted"
) => {
  await page.addInitScript(recorder, permission);
  await openApp(page);
  await page.waitForTimeout(STREAM_OPEN_MS);
};

const shownNotices = (page: Page) =>
  page.evaluate(() => (window as ShownWindow).__shown ?? []);

const shownBodies = async (page: Page) =>
  (await shownNotices(page)).map((shown) => shown.body);

const clickNotice = (page: Page, body: string) =>
  page.evaluate((text) => {
    (window as ShownWindow).__opened
      ?.find((shown) => shown.body === text)
      ?.open();
  }, body);

const linkedTo = (url: string) => {
  const search = new URL(url).searchParams;
  const param = (name: string) => search.get(name)?.replaceAll('"', "");
  return { message: param("message"), thread: param("thread") };
};

test("a Slack DM shows one browser notification while you are on Email", async ({
  page,
}) => {
  await recordNotifications(page);
  const text = `notice check ${Date.now()}`;
  await slackControl("/post", { channel: DM, user: SLACK.bob, text });
  const bodies = async () =>
    (await shownNotices(page)).map((shown) => shown.body);
  await expect.poll(bodies, { timeout: SHOWN_WITHIN_MS }).toContain(text);
  await page.waitForTimeout(STREAM_OPEN_MS);
  expect((await bodies()).filter((body) => body === text)).toHaveLength(1);
});

test("a Slack reply in a thread you started shows a browser notification", async ({
  page,
}) => {
  await recordNotifications(page);
  const tag = Date.now();
  const root = await slackControl<{ readonly ts: string }>("/post", {
    channel: SLACK.general,
    user: SLACK.alice,
    text: `thread root ${tag}`,
  });
  const text = `thread reply ${tag}`;
  await slackControl("/post", {
    channel: SLACK.general,
    user: SLACK.bob,
    text,
    threadTs: root.ts,
  });
  await expect
    .poll(
      async () =>
        (await shownNotices(page)).find((shown) => shown.body === text)?.title,
      { timeout: SHOWN_WITHIN_MS }
    )
    .toMatch(REPLY_TITLE);
});

test("two tabs in one browser show each Slack DM once", async ({ browser }) => {
  const context = await browser.newContext({ storageState: CHAT_STATE });
  await context.addInitScript(recorder, "granted");
  const tabs = [await context.newPage(), await context.newPage()];
  for (const tab of tabs) {
    await openApp(tab);
  }
  await tabs[0]?.waitForTimeout(STREAM_OPEN_MS);
  const tag = Date.now();
  const texts = Array.from(
    { length: TAB_DMS },
    (_, index) => `tab check ${tag} ${index}`
  );
  for (const text of texts) {
    await slackControl("/post", { channel: DM, user: SLACK.bob, text });
  }
  const timesShown = async () => {
    const all = (await Promise.all(tabs.map(shownBodies))).flat();
    return texts.map((text) => all.filter((body) => body === text).length);
  };
  await expect
    .poll(async () => Math.min(...(await timesShown())), {
      timeout: SHOWN_WITHIN_MS,
    })
    .toBe(1);
  await tabs[0]?.waitForTimeout(STREAM_OPEN_MS);
  expect(await timesShown()).toEqual(texts.map(() => 1));
  await context.close();
});

test("clicking a thread reply notification opens the thread on that reply", async ({
  page,
}) => {
  await recordNotifications(page);
  const tag = Date.now();
  const root = await slackControl<{ readonly ts: string }>("/post", {
    channel: SLACK.general,
    user: SLACK.alice,
    text: `linked root ${tag}`,
  });
  const text = `linked reply ${tag}`;
  const reply = await slackControl<{ readonly ts: string }>("/post", {
    channel: SLACK.general,
    user: SLACK.bob,
    text,
    threadTs: root.ts,
  });
  await expect
    .poll(() => shownBodies(page), { timeout: SHOWN_WITHIN_MS })
    .toContain(text);
  await clickNotice(page, text);
  await expect
    .poll(() => linkedTo(page.url()))
    .toEqual({ message: reply.ts, thread: root.ts });
  const target = threadPane(page).locator(
    "[data-linked-message] [data-message]"
  );
  await expect(target).toHaveAttribute("data-message", reply.ts);
  await expect(target).toContainText(text);
});

test("clicking a DM notification opens and highlights that message", async ({
  page,
}) => {
  await recordNotifications(page);
  const text = `linked dm ${Date.now()}`;
  const sent = await slackControl<{ readonly ts: string }>("/post", {
    channel: DM,
    user: SLACK.bob,
    text,
  });
  await expect
    .poll(() => shownBodies(page), { timeout: SHOWN_WITHIN_MS })
    .toContain(text);
  await clickNotice(page, text);
  await expect.poll(() => linkedTo(page.url()).message).toBe(sent.ts);
  const target = page.locator("[data-linked-message] [data-message]");
  await expect(target).toHaveAttribute("data-message", sent.ts);
  await expect(target).toContainText(text);
});

test("with notifications blocked, a Slack DM shows an in-app toast", async ({
  page,
}) => {
  await recordNotifications(page, "denied");
  const text = `blocked dm ${Date.now()}`;
  await slackControl("/post", { channel: DM, user: SLACK.bob, text });
  await expect(toasts(page).filter({ hasText: text })).toBeVisible({
    timeout: SHOWN_WITHIN_MS,
  });
  expect(await shownBodies(page)).not.toContain(text);
  await themedShots(page, test.info().outputPath(), "dm-toast");
});

test("after connecting Slack, notifications are offered once", async ({
  page,
}) => {
  await page.addInitScript(recorder, "default");
  await openApp(page);
  const prompt = toasts(page).filter({ hasText: "Turn on notifications" });
  await expect(prompt).toBeVisible({ timeout: SHOWN_WITHIN_MS });
  await themedShots(page, test.info().outputPath(), "permission-prompt");
  await prompt.getByRole("button", { name: "Turn on" }).click();
  await expect(prompt).toHaveCount(0);
  await page.reload();
  await expect(page.locator("[data-design=sidebar]")).toBeVisible();
  await page.waitForTimeout(STREAM_OPEN_MS);
  await expect(prompt).toHaveCount(0);
});
