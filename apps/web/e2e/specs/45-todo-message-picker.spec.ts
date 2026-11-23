import { expect, test } from "@playwright/test";
import { CHAT_STATE } from "../chat";
import {
  disconnectSlack,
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

test.use({ storageState: CHAT_STATE, viewport: { width: 1440, height: 900 } });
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
  ).toBeVisible();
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
    await page.screenshot({
      path: info.outputPath(`message-picker-${theme}.png`),
      animations: "disabled",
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
