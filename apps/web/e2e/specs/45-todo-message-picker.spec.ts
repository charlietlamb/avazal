import type { SearchPage } from "@avazal/schema/chat/api/search";
import type { TaskSource } from "@avazal/schema/tasks/tasks";
import { expect, type Route, test } from "@playwright/test";
import type { Schema } from "effect";
import { CHAT_STATE } from "../chat";
import {
  disconnectSlack,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
} from "../slack";
import { seedMessagePicker } from "../todo-sheet/message-picker-fixture";

const LABEL = "Search messages or paste a Slack link";
const POPUP = '[data-design="todo-message-search"]';
const QUERY = "Picker launch";
const REMOTE = "Picker launch notes from the unimported channel";
const GENERAL = "Picker launch notes from general";
let fixture: Awaited<ReturnType<typeof seedMessagePicker>>;
const listUrl = () =>
  `/chat?workspace=${fixture.workspaceId}&conversation=${fixture.generalId}&panel=list:${fixture.listId}`;

test.use({
  storageState: CHAT_STATE,
  viewport: { width: 1440, height: 900 },
  video: "on",
});
test.describe.configure({ mode: "serial" });
test.beforeAll(async ({ browser }) => {
  test.skip(SLACK_CONTROL === undefined, "needs the Slack fake");
  test.setTimeout(SYNC_TIMEOUT_MS * 3);
  fixture = await seedMessagePicker(browser);
});
test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await slackControl("/latency", { apiMs: 0, fileMs: 0 });
    await disconnectSlack(browser);
  }
});

test("searches across channels and persists an unimported message reference", async ({
  page,
}) => {
  test.setTimeout(SYNC_TIMEOUT_MS * 2);
  await page.goto(listUrl());
  await page.getByRole("button", { name: "New item" }).first().click();
  await page
    .getByRole("textbox", { name: "Item title", exact: true })
    .fill("Remote message selection");
  const input = page.getByRole("combobox", { name: LABEL });
  await input.fill(QUERY);
  await expect(
    page.getByRole("option").filter({ hasText: REMOTE })
  ).toContainText("Bob");
  await expect(
    page.getByRole("option").filter({ hasText: GENERAL })
  ).toBeVisible();
  await expect(
    page
      .getByRole("option")
      .filter({ hasText: "private material must stay hidden" })
  ).toHaveCount(0);
  const denied = await page.request.get(
    `/v1/chat/search/message?${new URLSearchParams({
      workspaceId: fixture.workspaceId,
      conversationId: fixture.privateMessage.channel,
      messageId: fixture.privateMessage.ts,
    })}`
  );
  expect(denied.ok()).toBe(true);
  expect((await denied.json()).message).toBeNull();
  await page.getByRole("option").filter({ hasText: REMOTE }).click();
  await expect(
    page.getByRole("button", { name: "Remove message", exact: true })
  ).toBeVisible();
  await page.getByRole("button", { name: "Create item", exact: true }).click();
  await expect(
    page
      .locator('[data-design="todo-row"]')
      .filter({ hasText: "Remote message selection" })
  ).toBeVisible();
  await expect(async () => {
    const response = await page.request.get(
      `/v1/chat/conversations/${fixture.generalId}/lists/${fixture.listId}`
    );
    const {
      tasks,
    }: { tasks: { title: string; values: Record<string, unknown> }[] } =
      await response.json();
    expect(
      JSON.stringify(
        tasks.find(({ values }) =>
          JSON.stringify(values.Col0).includes("Remote message selection")
        )?.values
      )
    ).toContain(fixture.remoteUrl);
  }).toPass({ timeout: 10_000 });
  await page.reload();
  await page
    .locator('[data-design="todo-row"]')
    .filter({ hasText: "Remote message selection" })
    .getByRole("button", { name: "Remote message selection", exact: true })
    .click();
  const pane = page.getByRole("complementary", { name: "Item details" });
  await expect(pane).toContainText(REMOTE);
  await expect(pane.locator('[data-design="todo-message-card"]')).toContainText(
    "Bob"
  );
});

test("debounces, reuses cached results and supports keyboard selection and paste", async ({
  page,
}, info) => {
  test.setTimeout(SYNC_TIMEOUT_MS * 2);
  await slackControl("/latency", { apiMs: 250, fileMs: 0 });
  await page.goto(listUrl());
  await page.getByRole("button", { name: "New item" }).first().click();
  let requests = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/v1/chat/search") {
      requests += 1;
    }
  });
  const input = page.getByRole("combobox", { name: LABEL });
  await input.fill("P");
  await page.waitForTimeout(250);
  expect(requests).toBe(0);
  const coldStart = performance.now();
  await input.fill(QUERY);
  await expect(page.locator(POPUP)).toContainText("Searching messages…");
  await expect(
    page.getByRole("option").filter({ hasText: REMOTE })
  ).toBeVisible();
  const coldMs = performance.now() - coldStart;
  expect(coldMs).toBeLessThan(5000);
  const coldRequests = requests;
  for (const theme of ["light", "dark"]) {
    await page.evaluate((value) => {
      document.documentElement.classList.toggle("dark", value === "dark");
      document.documentElement.style.colorScheme = value;
    }, theme);
    const path = info.outputPath(`message-picker-${theme}.png`);
    await page.screenshot({ path, animations: "disabled" });
    await info.attach(`message-picker-${theme}`, {
      path,
      contentType: "image/png",
    });
  }
  await input.fill("zzunfindablepicker");
  await expect(page.locator(POPUP)).toContainText("No matching messages");
  const beforeWarm = requests;
  const warmStart = performance.now();
  await input.fill(QUERY);
  await expect(
    page.getByRole("option").filter({ hasText: REMOTE })
  ).toBeVisible();
  const warmMs = performance.now() - warmStart;
  expect(requests).toBe(beforeWarm);
  expect(warmMs).toBeLessThan(1000);
  await input.press("ArrowDown");
  await input.press("Enter");
  await expect(
    page.getByRole("button", { name: "Remove message", exact: true })
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Remove message", exact: true })
    .click();
  await input.fill(fixture.remoteUrl);
  const beforePaste = requests;
  await input.press("Enter");
  await expect(
    page.getByRole("button", { name: "Remove message", exact: true })
  ).toBeVisible();
  expect(requests).toBe(beforePaste);
  console.log(
    `MESSAGE PICKER slack=250ms cold=${Math.round(coldMs)}ms warm=${Math.round(warmMs)}ms coldRequests=${coldRequests}`
  );
});

test("ignores stale results and allows genuine retry after a search failure", async ({
  page,
}) => {
  await page.goto(listUrl());
  await page.getByRole("button", { name: "New item" }).first().click();
  const input = page.getByRole("combobox", { name: LABEL });
  await page.route("**/v1/chat/search?**", async (route) => {
    if (
      new URL(route.request().url()).searchParams.get("q") === "oldpickerquery"
    ) {
      await new Promise((resolve) => setTimeout(resolve, 700));
    }
    await route.continue();
  });
  await input.fill("oldpickerquery");
  await page.waitForTimeout(220);
  await input.fill(QUERY);
  await expect(
    page.getByRole("option").filter({ hasText: REMOTE })
  ).toBeVisible();
  await page.waitForTimeout(800);
  await expect(
    page.getByRole("option").filter({ hasText: REMOTE })
  ).toBeVisible();
  await page.unroute("**/v1/chat/search?**");
  await page.route("**/v1/chat/search?**", (route) =>
    route.fulfill({ status: 503, body: "unavailable" })
  );
  await input.fill("retry picker");
  await expect(page.locator(POPUP).getByRole("alert")).toBeVisible();
  await page.unroute("**/v1/chat/search?**");
  await page
    .locator(POPUP)
    .getByRole("button", { name: "Retry search" })
    .click();
  await expect(page.locator(POPUP).getByRole("alert")).toHaveCount(0);
});

test("resolves an unimported message in a known channel and exits an untouched editor", async ({
  page,
}) => {
  await slackControl("/latency", { apiMs: 0, fileMs: 0 });
  const late = await slackControl<{ channel: string; ts: string }>("/post", {
    channel: "C0GENERAL",
    user: "U0BOB",
    text: "Picker late message missing from local history",
    ts: "1700000000.999999",
  });
  await page.goto(listUrl());
  const local = await page.request.get(
    `/v1/chat/conversations/${fixture.generalId}/messages/${late.ts}/replies`
  );
  expect(local.status()).toBe(404);
  const original = page
    .locator('[data-design="todo-row"]')
    .filter({ hasText: "Link a message" });
  await original.getByRole("button", { name: "Add link", exact: true }).click();
  const input = page.getByRole("combobox", { name: LABEL });
  await expect(input).toBeFocused();
  await input.press("Tab");
  await expect(input).toHaveCount(0);
  await page.getByRole("button", { name: "New item" }).first().click();
  await page
    .getByRole("textbox", { name: "Item title", exact: true })
    .fill("Known channel remote message");
  await input.fill("Picker late");
  await expect(
    page.getByRole("option").filter({ hasText: "missing from local history" })
  ).toBeVisible();
  await input.press("ArrowDown");
  await input.press("Enter");
  await expect(
    page.getByRole("button", { name: "Remove message", exact: true })
  ).toBeVisible();
  await page.getByRole("button", { name: "Create item", exact: true }).click();
  await page.reload();
  await page
    .locator('[data-design="todo-row"]')
    .filter({ hasText: "Known channel remote message" })
    .getByRole("button", { name: "Known channel remote message", exact: true })
    .click();
  const pane = page.getByRole("complementary", { name: "Item details" });
  await expect(pane).toContainText(
    "Picker late message missing from local history"
  );
  const linked = pane.locator('[data-design="todo-message-card"]');
  await expect(linked).toBeVisible();
  expect(late.channel).toBe("C0GENERAL");
});

test("persists a pasted bare reply permalink and resolves the reply after reload", async ({
  page,
}) => {
  await slackControl("/latency", { apiMs: 0, fileMs: 0 });
  expect(new URL(fixture.replyUrl).searchParams.has("thread_ts")).toBe(false);
  await page.goto(listUrl());
  await page.getByRole("button", { name: "New item" }).first().click();
  await page
    .getByRole("textbox", { name: "Item title", exact: true })
    .fill("Bare reply message selection");
  let searchRequests = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/v1/chat/search") {
      searchRequests += 1;
    }
  });
  const input = page.getByRole("combobox", { name: LABEL });
  await expect(input).toBeEditable();
  await input.focus();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.evaluate(
    (url) => navigator.clipboard.writeText(url),
    fixture.replyUrl
  );
  await input.press("ControlOrMeta+V");
  await expect(input).toHaveValue(fixture.replyUrl);
  await input.press("Enter");
  await expect(
    page.getByRole("button", { name: "Remove message", exact: true })
  ).toBeVisible();
  expect(searchRequests).toBe(0);
  await page.getByRole("button", { name: "Create item", exact: true }).click();
  await expect(async () => {
    const response = await page.request.get(
      `/v1/chat/conversations/${fixture.generalId}/lists/${fixture.listId}`
    );
    expect(response.ok()).toBe(true);
    const { tasks }: { tasks: { values: Record<string, unknown> }[] } =
      await response.json();
    const saved = tasks.find(({ values }) =>
      JSON.stringify(values.Col0).includes("Bare reply message selection")
    );
    expect(JSON.stringify(saved?.values)).toContain(fixture.replyUrl);
  }).toPass({ timeout: 10_000 });
  await page.reload();
  await page
    .locator('[data-design="todo-row"]')
    .filter({ hasText: "Bare reply message selection" })
    .getByRole("button", { name: "Bare reply message selection", exact: true })
    .click();
  const pane = page.getByRole("complementary", { name: "Item details" });
  const preview = pane.locator('[data-design="todo-message-card"]');
  await expect(preview).toContainText(fixture.replyText);
  await expect(preview).not.toContainText(REMOTE);
});

test("rapid typing waits 180ms and a distinguishable late response cannot replace current options", async ({
  page,
}) => {
  await slackControl("/latency", { apiMs: 0, fileMs: 0 });
  await page.goto(listUrl());
  const response = await page.request.get(
    `/v1/chat/search?${new URLSearchParams({
      workspaceId: fixture.workspaceId,
      q: QUERY,
      type: "messages",
      provider: "always",
      limit: "20",
    })}`
  );
  expect(response.ok()).toBe(true);
  const payload: Schema.Schema.Encoded<typeof SearchPage> =
    await response.json();
  const hit = payload.remoteMessages?.[0];
  expect(hit).toBeDefined();
  if (hit === undefined) {
    throw new Error("Expected a seeded message search hit");
  }
  const result = (text: string) => ({
    ...payload,
    more: false,
    remoteMessages: [
      {
        ...hit,
        content: {
          blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text }] }],
        },
      },
    ],
  });
  const pending = new Map<string, Route>();
  const queries: string[] = [];
  await page.route("**/v1/chat/search?**", (route) => {
    const q = new URL(route.request().url()).searchParams.get("q") ?? "";
    queries.push(q);
    pending.set(q, route);
  });
  await page.getByRole("button", { name: "New item" }).first().click();
  const input = page.getByRole("combobox", { name: LABEL });
  await expect(input).toBeEditable();
  await input.focus();
  await page.clock.install();
  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 1000))
  );
  await input.fill("P");
  await page.clock.runFor(200);
  expect(queries).toEqual([]);
  await input.fill("Pi");
  await page.clock.runFor(90);
  await input.fill("Picker old");
  await page.clock.runFor(179);
  expect(queries).toEqual([]);
  await page.clock.runFor(1);
  await expect.poll(() => queries).toEqual(["Picker old"]);
  await input.fill("Picker newest");
  await page.clock.runFor(179);
  expect(queries).toEqual(["Picker old"]);
  await expect(page.getByRole("option")).toHaveCount(0);
  await page.clock.runFor(1);
  await expect.poll(() => queries).toEqual(["Picker old", "Picker newest"]);
  await page.clock.resume();
  const newest = pending.get("Picker newest");
  const old = pending.get("Picker old");
  if (newest === undefined || old === undefined) {
    throw new Error("Expected both controlled search requests");
  }
  await newest.fulfill({ json: result("Newest picker response only") });
  await expect(page.getByRole("option")).toContainText(
    "Newest picker response only"
  );
  await old.fulfill({
    json: result("Obsolete picker response must stay hidden"),
  });
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      )
  );
  await expect(page.getByRole("option")).toHaveCount(1);
  await expect(page.getByRole("option")).toContainText(
    "Newest picker response only"
  );
  await expect(page.locator(POPUP)).not.toContainText(
    "Obsolete picker response must stay hidden"
  );
  await input.fill("");
  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 1000))
  );
  await page.clock.runFor(200);
  expect(queries).toEqual(["Picker old", "Picker newest"]);
  await expect(page.getByRole("option")).toHaveCount(0);
  await page.clock.resume();
});

test("offline authorization hides warmed detail and hover previews until revalidated", async ({
  page,
}) => {
  await slackControl("/latency", { apiMs: 0, fileMs: 0 });
  await page.goto(listUrl());
  const saved = page
    .locator('[data-design="todo-row"]')
    .filter({ hasText: "Remote message selection" });
  const title = saved.getByRole("button", {
    name: "Remote message selection",
    exact: true,
  });
  const pane = page.getByRole("complementary", { name: "Item details" });
  await title.click();
  await expect(pane.locator('[data-design="todo-message-card"]')).toContainText(
    REMOTE
  );
  const cell = saved.locator('button[data-cell$=":Col4"]');
  const hover = page.locator('[data-design="todo-message-preview"]');
  await cell.hover();
  await expect(hover).toContainText(REMOTE);
  const original = page
    .locator('[data-design="todo-row"]')
    .filter({ hasText: "Link a message" })
    .getByRole("button", { name: "Link a message", exact: true });
  await original.click();
  await expect(hover).toHaveCount(0);
  await page.context().setOffline(true);
  try {
    await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
    await title.click();
    await expect(pane.locator('[data-ref-state="loading"]')).toBeVisible();
    await expect(pane).not.toContainText(REMOTE);
    await cell.hover();
    await page.waitForTimeout(600);
    await expect(hover).toHaveCount(0);
  } finally {
    await page.context().setOffline(false);
  }
  await expect(pane.locator('[data-design="todo-message-card"]')).toContainText(
    REMOTE
  );
  await original.hover();
  await cell.hover();
  await expect(hover).toContainText(REMOTE);
});

test("revoked private access rejects cached selection and hides a warmed imported reference", async ({
  page,
}) => {
  test.setTimeout(SYNC_TIMEOUT_MS * 3);
  await slackControl("/latency", { apiMs: 0, fileMs: 0 });
  const channel = fixture.privateMessage.channel;
  const privateText = "Picker launch private material must stay hidden";
  const query = "Picker launch private";
  await slackControl("/join", { channel, user: SLACK.alice });
  try {
    await page.goto(listUrl());
    const imported = await page.request.put(
      `/v1/chat/workspaces/${fixture.workspaceId}/import`,
      { data: { mode: "all" } }
    );
    expect(imported.ok()).toBe(true);
    await expect(async () => {
      const response = await page.request.get(
        `/v1/chat/sidebar?workspaceId=${fixture.workspaceId}&scope=imported`
      );
      expect(response.ok()).toBe(true);
      const sidebar: {
        rows: { conversation: { id: string; externalId: string } }[];
      } = await response.json();
      const known = sidebar.rows.find(
        ({ conversation }) => conversation.externalId === channel
      );
      expect(known).toBeDefined();
      const history = await page.request.get(
        `/v1/chat/conversations/${known?.conversation.id}/messages`
      );
      expect(history.ok()).toBe(true);
      expect(await history.text()).toContain(privateText);
    }).toPass({ timeout: SYNC_TIMEOUT_MS });
    await page.reload();
    await page.getByRole("button", { name: "New item" }).first().click();
    await page
      .getByRole("textbox", { name: "Item title", exact: true })
      .fill("Private reference revocation");
    const input = page.getByRole("combobox", { name: LABEL });
    await input.fill(query);
    const option = page.getByRole("option").filter({ hasText: privateText });
    await expect(option).toBeVisible();
    await option.click();
    await expect(
      page.getByRole("button", { name: "Remove message", exact: true })
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Create item", exact: true })
      .click();
    const saved = page
      .locator('[data-design="todo-row"]')
      .filter({ hasText: "Private reference revocation" });
    await saved
      .getByRole("button", {
        name: "Private reference revocation",
        exact: true,
      })
      .click();
    const pane = page.getByRole("complementary", { name: "Item details" });
    await expect(
      pane.locator('[data-design="todo-message-card"]')
    ).toContainText(privateText);
    await saved.locator('button[data-cell$=":Col4"]').hover();
    await expect(
      page.locator('[data-design="todo-message-preview"]')
    ).toContainText(privateText);
    const original = page
      .locator('[data-design="todo-row"]')
      .filter({ hasText: "Link a message" });
    await original
      .getByRole("button", { name: "Link a message", exact: true })
      .click();
    await expect(pane.locator('[data-design="todo-message-card"]')).toHaveCount(
      0
    );
    await page.getByRole("button", { name: "New item" }).first().click();
    let searches = 0;
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === "/v1/chat/search") {
        searches += 1;
      }
    });
    await input.fill(query);
    await expect(option).toBeVisible();
    expect(searches).toBe(0);
    await slackControl("/leave", { channel, user: SLACK.alice, silent: true });
    const denied = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return (
        url.pathname === "/v1/chat/search/message" &&
        url.searchParams.get("conversationId") === channel
      );
    });
    await option.click();
    const confirmation = await denied;
    expect(confirmation.ok()).toBe(true);
    expect((await confirmation.json()).message).toBeNull();
    await expect(page.locator(POPUP).getByRole("alert")).toContainText(
      "Couldn’t attach this message"
    );
    await expect(option).toHaveCount(0);
    await expect.poll(() => searches).toBeGreaterThan(0);
    await expect(
      page.getByRole("button", { name: "Remove message", exact: true })
    ).toHaveCount(0);
    await input.press("Escape");
    await expect(page.locator(POPUP)).toHaveCount(0);
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(input).toHaveCount(0);
    await expect(async () => {
      const response = await page.request.get(
        `/v1/chat/conversations/${fixture.generalId}/lists/${fixture.listId}`
      );
      expect(response.ok()).toBe(true);
      const data: { tasks: { values: Record<string, unknown> }[] } =
        await response.json();
      const untouched = data.tasks.find(({ values }) =>
        JSON.stringify(values.Col0).includes("Link a message")
      );
      expect(untouched).toBeDefined();
      expect(JSON.stringify(untouched?.values.Col4 ?? null)).not.toContain(
        channel
      );
    }).toPass({ timeout: 10_000 });
    let pendingPreview: Route | undefined;
    await page.route("**/v1/chat/search/message?**", (route) => {
      if (
        new URL(route.request().url()).searchParams.get("conversationId") ===
        channel
      ) {
        pendingPreview = route;
        return;
      }
      return route.fallback();
    });
    await saved
      .getByRole("button", {
        name: "Private reference revocation",
        exact: true,
      })
      .click();
    await expect.poll(() => pendingPreview !== undefined).toBe(true);
    await expect(pane.locator('[data-ref-state="loading"]')).toBeVisible();
    await expect(pane).not.toContainText(privateText);
    const validation = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return (
        url.pathname === "/v1/chat/search/message" &&
        url.searchParams.get("conversationId") === channel
      );
    });
    await pendingPreview?.continue();
    const validated: { message: unknown; provider: string } = await (
      await validation
    ).json();
    expect(validated.message).toBeNull();
    if (validated.provider === "searched") {
      await expect(
        pane.getByText("Message unavailable", { exact: true })
      ).toBeVisible();
    } else {
      await expect(pane.getByRole("alert")).toHaveText(
        "Couldn’t load this message."
      );
      await expect(
        pane.getByRole("button", { name: "Retry message" })
      ).toBeVisible();
    }
    await expect(pane).not.toContainText(privateText);
    await expect(pane.locator('[data-design="todo-message-card"]')).toHaveCount(
      0
    );
  } finally {
    await slackControl("/leave", { channel, user: SLACK.alice, silent: true });
  }
});

test("search and saved preview show an author absent from the loaded directory", async ({
  page,
}) => {
  const author = "Picker Author Unseen";
  const text = "Picker unseen author authoritative profile";
  await slackControl("/latency", { apiMs: 0, fileMs: 0 });
  await page.goto(listUrl());
  await page.getByRole("button", { name: "New item" }).first().click();
  await slackControl("/user", {
    id: "U0PICKERUNSEEN",
    name: "picker-unseen",
    realName: author,
    displayName: author,
  });
  await slackControl("/post", {
    channel: SLACK.random,
    user: "U0PICKERUNSEEN",
    text,
  });
  await page
    .getByRole("textbox", { name: "Item title", exact: true })
    .fill("Unseen author reference");
  const input = page.getByRole("combobox", { name: LABEL });
  await input.fill("Picker unseen author");
  const option = page.getByRole("option").filter({ hasText: text });
  await expect(option).toContainText(author);
  await option.click();
  await expect(
    page.getByRole("button", { name: "Remove message", exact: true })
  ).toBeVisible();
  await page.getByRole("button", { name: "Create item", exact: true }).click();
  await expect(
    page
      .locator('[data-design="todo-row"]')
      .filter({ hasText: "Unseen author reference" })
  ).toBeVisible();
  await page.reload();
  await page
    .locator('[data-design="todo-row"]')
    .filter({ hasText: "Unseen author reference" })
    .getByRole("button", { name: "Unseen author reference", exact: true })
    .click();
  const preview = page
    .getByRole("complementary", { name: "Item details" })
    .locator('[data-design="todo-message-card"]');
  await expect(preview).toContainText(text);
  await expect(preview).toContainText(author);
  await expect(preview).not.toContainText("Unknown");
});

test("keeps focus during validation and lets an inline rejection retry", async ({
  page,
}, info) => {
  await slackControl("/latency", { apiMs: 0, fileMs: 0 });
  await page.goto(listUrl());
  const row = page
    .locator('[data-design="todo-row"]')
    .filter({ hasText: "Link a message" });
  await row.getByRole("button", { name: "Add link", exact: true }).click();
  const input = page.getByRole("combobox", { name: LABEL });
  await input.fill(REMOTE);
  await expect(
    page.getByRole("option").filter({ hasText: REMOTE })
  ).toBeVisible();
  let pending: Route | undefined;
  let confirmations = 0;
  await page.route("**/v1/chat/search/message?**", (route) => {
    confirmations += 1;
    pending = route;
  });
  await input.press("ArrowDown");
  await input.press("Enter");
  await expect.poll(() => pending !== undefined).toBe(true);
  await expect(page.locator(POPUP)).toContainText("Attaching message…");
  await expect(input).toBeFocused();
  await expect(input).toBeEnabled();
  await expect(input).toHaveAttribute("readonly", "");
  await input.press("Enter");
  expect(confirmations).toBe(1);
  await pending?.fulfill({ json: { message: null, provider: "searched" } });
  await expect(page.locator(POPUP).getByRole("alert")).toContainText(
    "Couldn’t attach this message"
  );
  await expect(input).toBeFocused();
  await expect(input).toHaveValue(REMOTE);
  await expect(input).not.toHaveAttribute("readonly");
  const response = await page.request.get(
    `/v1/chat/conversations/${fixture.generalId}/lists/${fixture.listId}`
  );
  expect(response.ok()).toBe(true);
  const data: { tasks: { values: Record<string, unknown> }[] } =
    await response.json();
  const untouched = data.tasks.find(({ values }) =>
    JSON.stringify(values.Col0).includes("Link a message")
  );
  expect(untouched).toBeDefined();
  expect(JSON.stringify(untouched?.values.Col4 ?? null)).not.toContain(
    fixture.remoteUrl
  );
  for (const theme of ["light", "dark"]) {
    await page.evaluate((value) => {
      document.documentElement.classList.toggle("dark", value === "dark");
      document.documentElement.style.colorScheme = value;
    }, theme);
    await page.screenshot({
      path: info.outputPath(`inline-rejection-${theme}.png`),
      animations: "disabled",
    });
  }
  await page.unroute("**/v1/chat/search/message?**");
  await page.getByRole("button", { name: "Retry attachment" }).click();
  await expect(input).toHaveCount(0);
  await expect(row.locator('[data-design="todo-ref"]')).toBeVisible();
  await page.reload();
  await row
    .getByRole("button", { name: "Link a message", exact: true })
    .click();
  await expect(
    page.getByRole("complementary", { name: "Item details" })
  ).toContainText(REMOTE);
});

test("keeps a new-item draft mounted when delayed list members arrive", async ({
  page,
}, info) => {
  await slackControl("/latency", { apiMs: 0, fileMs: 0 });
  const endpoint = `/v1/chat/conversations/${fixture.generalId}/lists/${fixture.listId}`;
  let arriving = false;
  let pending: Route | undefined;
  await page.route(`**${endpoint}`, async (route) => {
    if (arriving) {
      pending = route;
      return;
    }
    const response = await route.fetch();
    const source: Schema.Schema.Encoded<typeof TaskSource> =
      await response.json();
    expect(source.members.length).toBeGreaterThan(0);
    await route.fulfill({ json: { ...source, members: [] } });
  });
  await page.goto(listUrl());
  await expect(page.locator('[data-design="todo-row"]').first()).toBeVisible();
  await page.getByRole("button", { name: "New item" }).first().click();
  const dialog = page.locator('[data-design="todo-new-item-dialog"]');
  const title = dialog.getByRole("textbox", {
    name: "Item title",
    exact: true,
  });
  await title.fill("Draft survives member arrival");
  await page.getByRole("combobox", { name: LABEL }).fill(REMOTE);
  await page.getByRole("option").filter({ hasText: REMOTE }).click();
  await expect(
    dialog.getByRole("button", { name: "Remove message" })
  ).toBeVisible();
  const originalDialog = await dialog.elementHandle();
  const originalTitle = await title.elementHandle();
  await page.clock.install();
  await page.clock.fastForward(10_001);
  arriving = true;
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));
    Reflect.deleteProperty(document, "visibilityState");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(() => pending !== undefined).toBe(true);
  const loaded = page.waitForResponse(
    (response) => new URL(response.url()).pathname === endpoint && response.ok()
  );
  await pending?.continue();
  const source: Schema.Schema.Encoded<typeof TaskSource> = await (
    await loaded
  ).json();
  expect(source.members.length).toBeGreaterThan(0);
  await page.clock.runFor(100);
  await expect(title).toHaveValue("Draft survives member arrival");
  await expect(
    dialog.getByRole("button", { name: "Remove message" })
  ).toBeVisible();
  expect(
    await dialog.evaluate((node, original) => node === original, originalDialog)
  ).toBe(true);
  expect(
    await title.evaluate((node, original) => node === original, originalTitle)
  ).toBe(true);
  await expect(
    dialog.getByRole("button", { name: "Create item", exact: true })
  ).toBeEnabled();
  for (const theme of ["light", "dark"] as const) {
    await page.evaluate((value) => {
      document.documentElement.classList.toggle("dark", value === "dark");
    }, theme);
    await page.screenshot({
      path: info.outputPath(`member-arrival-${theme}.png`),
      animations: "disabled",
    });
  }
  await dialog
    .getByRole("button", { name: "Create item", exact: true })
    .click();
  await expect(
    page
      .locator('[data-design="todo-row"]')
      .filter({ hasText: "Draft survives member arrival" })
  ).toBeVisible();
});

test("authorized app references retain persona and rich formatting in detail and hover", async ({
  page,
}, info) => {
  const text = "Picker app persona structured approval";
  await slackControl("/latency", { apiMs: 0, fileMs: 0 });
  const posted = await slackControl<{ channel: string; ts: string }>("/post", {
    channel: SLACK.random,
    user: SLACK.bob,
    text,
    extra: {
      subtype: "bot_message",
      bot_id: "B0PICKER",
      username: "Picker Helper",
      bot_profile: {
        id: "B0PICKER",
        app_id: "A0PICKER",
        name: "Helper",
        icons: {},
      },
    },
    blocks: [
      {
        type: "rich_text",
        elements: [
          {
            type: "rich_text_list",
            style: "ordered",
            indent: 0,
            elements: [
              {
                type: "rich_text_section",
                elements: [{ type: "text", text, style: { bold: true } }],
              },
            ],
          },
        ],
      },
    ],
  });
  await page.goto(listUrl());
  await page.getByRole("button", { name: "New item" }).first().click();
  await page
    .getByRole("textbox", { name: "Item title", exact: true })
    .fill("App persona reference");
  const input = page.getByRole("combobox", { name: LABEL });
  await input.fill(
    `https://fake-workspace.slack.com/archives/${posted.channel}/p${posted.ts.replace(".", "")}`
  );
  await input.press("Enter");
  await expect(
    page.getByRole("button", { name: "Remove message", exact: true })
  ).toBeVisible();
  await page.getByRole("button", { name: "Create item", exact: true }).click();
  const row = page
    .locator('[data-design="todo-row"]')
    .filter({ hasText: "App persona reference" });
  const title = row.getByRole("button", {
    name: "App persona reference",
    exact: true,
  });
  await title.click();
  const card = page
    .getByRole("complementary", { name: "Item details" })
    .locator('[data-design="todo-message-card"]');
  await expect(card).toContainText("Picker Helper");
  await expect(card.locator("ol li .font-bold")).toHaveText(text);
  await row.locator('button[data-cell$=":Col4"]').hover();
  const hover = page.locator('[data-design="todo-message-preview"]');
  await expect(hover).toContainText("Picker Helper");
  await expect(hover.locator("ol li .font-bold")).toHaveText(text);
  for (const theme of ["light", "dark"]) {
    await page.evaluate((value) => {
      document.documentElement.classList.toggle("dark", value === "dark");
      document.documentElement.style.colorScheme = value;
    }, theme);
    await page.screenshot({
      path: info.outputPath(`app-reference-${theme}.png`),
      animations: "disabled",
    });
  }
});
