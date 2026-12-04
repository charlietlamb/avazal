import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE, prepareChat, threadPane } from "../chat";
import { expectHydrated } from "../hydration";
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
const NOT_GENERAL = "C0NOTGENERAL";
const SHOWN_WITHIN_MS = 5000;
const STREAM_OPEN_MS = 1000;
const REPLY_TITLE = / replied in #general$/;
const PAUSED_MENU = /Notifications paused/;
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
  await slackControl("/conversation", {
    id: NOT_GENERAL,
    kind: "private_channel",
    name: "notification-testing",
    members: [SLACK.alice, SLACK.bob],
  });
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
        const body = await response.text();
        return (
          response.ok() && [DM, NOT_GENERAL].every((id) => body.includes(id))
        );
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
  let permission =
    initial === "unavailable" || initial === "error" ? "granted" : initial;
  class Recorded extends EventTarget {
    static get permission() {
      return permission;
    }
    static requestPermission() {
      permission = "granted";
      return Promise.resolve(permission);
    }
    constructor(title: string, options?: NotificationOptions) {
      super();
      if (initial === "unavailable") {
        throw new TypeError("Notifications require a service worker");
      }
      const body = options?.body ?? "";
      setTimeout(() => {
        if (initial === "error") {
          this.dispatchEvent(new Event("error"));
          return;
        }
        this.dispatchEvent(new Event("show"));
        store.__shown?.push({ title, body });
        store.__opened?.push({
          body,
          open: () => this.dispatchEvent(new Event("click")),
        });
      }, 0);
    }
    close() {
      setTimeout(() => this.dispatchEvent(new Event("close")), 0);
    }
  }
  Object.defineProperty(window, "Notification", { value: Recorded });
};

const emailNav = (page: Page) =>
  page.getByRole("navigation", { name: "Apps" }).getByRole("link", {
    name: "Email",
  });

const openApp = async (page: Page) => {
  await page.goto("/w");
  await expectHydrated(emailNav(page));
};

const recordNotifications = async (
  page: Page,
  permission: NotificationPermission | "unavailable" | "error" = "granted"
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

test("a new tab recovers a Slack DM after the claiming tab closes", async ({
  context,
  page,
}) => {
  const claimed = Promise.withResolvers<void>();
  const closed = Promise.withResolvers<void>();
  const claims = "**/v1/notices/claim";
  await page.route(claims, async (route) => {
    const response = await route.fetch({ maxRetries: 0 });
    expect(await response.json()).toBe(true);
    claimed.resolve();
    await closed.promise;
  });
  await recordNotifications(page);
  const text = `recover after tab close ${Date.now()}`;
  await slackControl("/post", { channel: DM, user: SLACK.bob, text });
  await claimed.promise;
  expect(await shownBodies(page)).not.toContain(text);
  await page.close();
  closed.resolve();

  const peer = await context.newPage();
  const ack = peer.waitForResponse((response) =>
    response.url().endsWith("/v1/notices/claim/ack")
  );
  await recordNotifications(peer);
  await expect
    .poll(
      async () => (await shownBodies(peer)).filter((body) => body === text),
      {
        timeout: 30_000,
      }
    )
    .toEqual([text]);
  expect(await (await ack).json()).toBe(true);
});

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

test("resuming an overlapping Slack pause restores DM alerts", async ({
  page,
}) => {
  await page.addInitScript(recorder, "granted");
  const workspaceId = await slackWorkspaceId(page);
  const now = Math.floor(Date.now() / 1000);
  const end = now + 3600;
  expect(
    await slackControl("/dnd-schedule", {
      user: SLACK.alice,
      start: now - 3600,
      end,
    })
  ).toBe("ok");

  const chatUrl = `/w/chat?workspace=${workspaceId}`;
  const account = page.getByRole("button", { name: "Account and status" });
  const changePause = async (menu: string | RegExp, label: string) => {
    await expectHydrated(account);
    await account.click();
    await page.getByRole("menuitem", { name: menu }).hover();
    const persisted = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname.endsWith("/me/dnd") &&
        response.request().method() === "PUT"
    );
    await page.getByRole("menuitem", { name: label }).click();
    const response = await persisted;
    expect(response.status()).toBe(200);
    return (await response.json()).presence.dndUntil;
  };

  await page.goto(chatUrl);
  expect(await changePause("Pause notifications", "For 30 minutes")).toBe(
    new Date(end * 1000).toISOString()
  );
  await account.click();
  await expect(page.getByRole("menuitem", { name: PAUSED_MENU })).toBeVisible();
  await themedShots(page, test.info().outputPath(), "scheduled-pause");

  await page.keyboard.press("Escape");
  await emailNav(page).click();
  await expect(page).toHaveURL((url) => url.pathname === "/w");
  const suppressed = `paused-dm-${now}`;
  await slackControl("/post", {
    channel: DM,
    user: SLACK.bob,
    text: suppressed,
  });
  const search = new URLSearchParams({
    workspaceId,
    q: suppressed,
    type: "all",
    provider: "never",
  });
  await expect
    .poll(async () => {
      const response = await page.request.get(`/v1/chat/search?${search}`);
      return response.ok() && (await response.text()).includes(suppressed);
    })
    .toBe(true);
  await page.waitForTimeout(STREAM_OPEN_MS);
  expect(await shownBodies(page)).not.toContain(suppressed);

  await page.goto(chatUrl);
  expect(await changePause(PAUSED_MENU, "Resume notifications")).toBeNull();
  await account.click();
  await expect(
    page.getByRole("menuitem", { name: "Pause notifications" })
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await emailNav(page).click();
  await expect(page).toHaveURL((url) => url.pathname === "/w");
  const restored = `resumed-dm-${now}`;
  await slackControl("/post", {
    channel: DM,
    user: SLACK.bob,
    text: restored,
  });
  await expect
    .poll(() => shownBodies(page), { timeout: SHOWN_WITHIN_MS })
    .toEqual([restored]);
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

const broadcast = (range: "channel" | "everyone" | "here", text: string) => ({
  text: `<!${range}> ${text}`,
  blocks: [
    {
      type: "rich_text",
      elements: [
        {
          type: "rich_text_section",
          elements: [
            { type: "broadcast", range },
            { type: "text", text: ` ${text}` },
          ],
        },
      ],
    },
  ],
});

test("a channel broadcast alerts in a new post but not inside an unfollowed thread", async ({
  page,
}) => {
  await recordNotifications(page);
  const tag = Date.now();
  const root = await slackControl<{ readonly ts: string }>("/post", {
    channel: SLACK.general,
    user: SLACK.bob,
    text: `unfollowed root ${tag}`,
  });
  await slackControl("/post", {
    channel: SLACK.general,
    user: SLACK.bob,
    ...broadcast("channel", `quiet thread ${tag}`),
    threadTs: root.ts,
  });
  await slackControl("/post", {
    channel: SLACK.general,
    user: SLACK.bob,
    ...broadcast("channel", `loud post ${tag}`),
  });
  const matching = async () =>
    (await shownBodies(page)).filter((body) => body.includes(String(tag)));
  await expect
    .poll(matching, { timeout: SHOWN_WITHIN_MS })
    .toEqual([`@channel loud post ${tag}`]);
  await page.waitForTimeout(STREAM_OPEN_MS);
  expect(await matching()).toEqual([`@channel loud post ${tag}`]);
});

test("an everyone broadcast alerts only in Slack's actual general channel", async ({
  page,
}) => {
  await recordNotifications(page);
  const tag = Date.now();
  for (const channel of [NOT_GENERAL, SLACK.general]) {
    await slackControl("/post", {
      channel,
      user: SLACK.bob,
      ...broadcast("everyone", `everyone ${channel} ${tag}`),
    });
    await slackControl("/post", {
      channel,
      user: SLACK.bob,
      ...broadcast("channel", `channel ${channel} ${tag}`),
    });
  }
  const matching = async () =>
    (await shownBodies(page))
      .filter((body) => body.endsWith(String(tag)))
      .sort();
  await expect
    .poll(matching, { timeout: SHOWN_WITHIN_MS })
    .toEqual([
      `@channel channel ${SLACK.general} ${tag}`,
      `@channel channel ${NOT_GENERAL} ${tag}`,
      `@everyone everyone ${SLACK.general} ${tag}`,
    ]);
  await page.waitForTimeout(STREAM_OPEN_MS);
  expect(await matching()).toHaveLength(3);
});

test("a here broadcast alerts when the Slack provider reports the recipient active", async ({
  page,
}) => {
  await recordNotifications(page);
  const workspaceId = await slackWorkspaceId(page);
  const client = await page.context().newPage();
  try {
    const heartbeat = await client.request.post("/v1/realtime/heartbeat", {
      data: { workspaceIds: [workspaceId], watching: [] },
    });
    expect(heartbeat.ok()).toBe(true);
    expect(await heartbeat.json()).toMatchObject({
      workspaces: [
        {
          workspaceId,
          presences: expect.arrayContaining([
            expect.objectContaining({
              memberId: SLACK.alice,
              source: "avazal",
              state: "active",
            }),
          ]),
        },
      ],
    });
    const text = `active recipient ${Date.now()}`;
    await slackControl("/post", {
      channel: SLACK.general,
      user: SLACK.bob,
      ...broadcast("here", text),
    });
    await expect
      .poll(() => shownBodies(page), { timeout: SHOWN_WITHIN_MS })
      .toContain(`@here ${text}`);
  } finally {
    await client.close();
  }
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

for (const unavailable of ["denied", "unavailable", "error"] as const) {
  test(`a Slack DM shows an in-app toast when native notifications are ${unavailable}`, async ({
    page,
  }) => {
    await recordNotifications(page, unavailable);
    const text = `fallback dm ${Date.now()}`;
    const ack = page.waitForResponse((response) =>
      response.url().endsWith("/v1/notices/claim/ack")
    );
    await slackControl("/post", { channel: DM, user: SLACK.bob, text });
    await expect(toasts(page).filter({ hasText: text })).toBeVisible({
      timeout: SHOWN_WITHIN_MS,
    });
    expect(await shownBodies(page)).not.toContain(text);
    expect(await (await ack).json()).toBe(true);
    if (unavailable === "denied") {
      await themedShots(page, test.info().outputPath(), "dm-toast");
    }
  });
}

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
  await expectHydrated(emailNav(page));
  await page.waitForTimeout(STREAM_OPEN_MS);
  await expect(prompt).toHaveCount(0);
});
