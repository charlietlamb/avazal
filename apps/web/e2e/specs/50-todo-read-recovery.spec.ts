import { expect, type Page, type TestInfo, test } from "@playwright/test";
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

const TITLE = "Recover the todo reads";
const DOCUMENT = "Recovery plan";
const COMMENT = "The recovery plan is ready for review.";
const RETRY = /^Retry(?: in \d+s)?$/;
const COOLDOWN = /^Retry in \d+s$/;
const DETAIL = /\/v1\/work\/items\/[^/?]+\?conversationId=/;
const COMMENTS =
  /\/v1\/chat\/conversations\/[^/]+\/lists\/[^/]+\/items\/[^/]+\/comments(?:\?.*)?$/;
const ERRORS = [
  "Couldn’t check completion. Try again.",
  "Couldn’t load the development link. Try again.",
  "Couldn’t load linked documents.",
];
let workspaceId = "";
let conversationId = "";
let listId = "";
let itemId = "";
let workId = "";
const pane = (page: Page) =>
  page.getByRole("complementary", { name: "Item details" });
const open = async (page: Page) => {
  await page.goto(
    `/w/chat?workspace=${workspaceId}&conversation=${conversationId}&panel=list:${listId}`
  );
  await expect(page.locator(`[data-cell="${itemId}:Col0"]`)).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
  await page.clock.install();
  await page.locator(`[data-cell="${itemId}:Col0"]`).click();
  await expect(pane(page)).toBeVisible();
};
const screenshots = async (page: Page, info: TestInfo, state: string) => {
  for (const theme of ["light", "dark"]) {
    await page.evaluate((value) => {
      localStorage.setItem("theme", value);
      document.documentElement.classList.toggle("dark", value === "dark");
      document.documentElement.style.colorScheme = value;
    }, theme);
    await page.screenshot({
      animations: "disabled",
      path: info.outputPath(`${state}-${theme}.png`),
    });
  }
};
const healthy = async (page: Page) => {
  for (const message of ERRORS) {
    await expect(pane(page).getByText(message, { exact: true })).toHaveCount(0);
  }
  await expect(pane(page).getByRole("link", { name: DOCUMENT })).toBeVisible();
  await expect(pane(page).getByText(COMMENT, { exact: true })).toBeVisible();
  await expect(pane(page).getByRole("button", { name: RETRY })).toHaveCount(0);
  await expect(
    pane(page).getByRole("button", { name: "Mark done", exact: true })
  ).toBeEnabled();
};
const failures = async (page: Page, comments = "Couldn’t load comments.") => {
  for (const message of [...ERRORS, comments]) {
    await expect(pane(page).getByText(message, { exact: true })).toBeVisible();
  }
  await expect(pane(page).getByText("No comments yet.")).toHaveCount(0);
  await expect(
    pane(page).getByRole("button", { name: "Mark done", exact: true })
  ).toBeDisabled();
  await expect(
    pane(page).getByRole("button", { name: "Complete todo now" })
  ).toHaveCount(0);
};
const intercept = async (page: Page, status: number, body: unknown) => {
  const requests: { path: string; status: number }[] = [];
  page.on("response", (response) => {
    if (
      (DETAIL.test(response.url()) || COMMENTS.test(response.url())) &&
      response.status() === status
    ) {
      requests.push({
        path: new URL(response.url()).pathname,
        status: response.status(),
      });
    }
  });
  for (const pattern of [DETAIL, COMMENTS]) {
    await page.route(pattern, async (route) => {
      if (route.request().method() !== "GET") {
        return route.fallback();
      }
      await route.fulfill({ status, json: body });
    });
  }
  return requests;
};
const retry = async (page: Page) => {
  await page.unroute(DETAIL);
  await page.unroute(COMMENTS);
  await pane(page)
    .locator('[data-design="todo-pane-completion"]')
    .getByRole("button", { name: "Retry", exact: true })
    .click();
  await pane(page)
    .getByRole("region", { name: "Activity", exact: true })
    .getByRole("button", { name: "Retry", exact: true })
    .click();
  await healthy(page);
};
const refresh = async (page: Page) => {
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.clock.fastForward(21_000);
  await page.evaluate(() => {
    Reflect.deleteProperty(document, "visibilityState");
    document.dispatchEvent(new Event("visibilitychange"));
  });
};

test.use({ storageState: CHAT_STATE, viewport: { width: 1440, height: 1000 } });
test.describe.configure({ mode: "serial" });
test.beforeAll(async ({ browser }) => {
  test.skip(SLACK_CONTROL === undefined, "needs the Slack fake");
  test.setTimeout(SYNC_TIMEOUT_MS * 2);
  await disconnectSlack(browser);
  await prepareChat(browser);
  const list = await slackControl<{ id: string; itemIds: string[] }>("/list", {
    title: "Todo",
    user: SLACK.bob,
    schema: [
      { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
      { id: "Col1", name: "Done", type: "todo_completed" },
    ],
    items: [
      {
        fields: { Col0: { text: TITLE }, Col1: { checkbox: false } },
        comments: [{ user: SLACK.bob, text: COMMENT }],
      },
    ],
  });
  listId = list.id;
  itemId = list.itemIds[0] ?? "";
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  workspaceId = await slackWorkspaceId(page);
  const imported = await page.request.put(
    `/v1/chat/workspaces/${workspaceId}/import`,
    { data: { mode: "all" } }
  );
  expect(imported.ok()).toBe(true);
  await expect(async () => {
    const response = await page.request.get(
      `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`
    );
    expect(response.ok()).toBe(true);
    const {
      rows,
    }: { rows: { conversation: { externalId: string; id: string } }[] } =
      await response.json();
    conversationId =
      rows.find(({ conversation }) => conversation.externalId === SLACK.general)
        ?.conversation.id ?? "";
    expect(conversationId).not.toBe("");
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  const source = await page.request.get(
    `/v1/chat/conversations/${conversationId}/lists/${listId}`
  );
  expect(source.ok()).toBe(true);
  const { tasks }: { tasks: { id: string; work: { id: string } }[] } =
    await source.json();
  workId = tasks.find(({ id }) => id === itemId)?.work.id ?? "";
  expect(workId).not.toBe("");
  const created = await page.request.post("/v1/documents", {
    data: {
      kind: "file",
      name: DOCUMENT,
      parentId: null,
      markdown: "A hermetic recovery regression.",
    },
  });
  expect(created.ok()).toBe(true);
  const { id: documentId }: { id: string } = await created.json();
  const linked = await page.request.post(`/v1/work/items/${workId}/documents`, {
    data: { conversationId, documentId },
  });
  expect(linked.ok()).toBe(true);
  const detail = await page.request.get(
    `/v1/work/items/${workId}?conversationId=${conversationId}`
  );
  expect(detail.status()).toBe(200);
  expect(await detail.json()).toMatchObject({
    documents: [
      expect.objectContaining({
        node: expect.objectContaining({ name: DOCUMENT }),
      }),
    ],
    completion: { writable: true, completed: false },
  });
  const comments = await page.request.get(
    `/v1/chat/conversations/${conversationId}/lists/${listId}/items/${itemId}/comments`
  );
  expect(comments.status()).toBe(200);
  expect(JSON.stringify(await comments.json())).toContain(COMMENT);
  await context.close();
});
test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

for (const wire of ["legacy", "metadata"] as const) {
  test(`${wire} Slack busy failures share a cooldown without observer request storms and recover all four reads`, async ({
    page,
  }, info) => {
    const requests = await intercept(page, 422, {
      _tag: "ChatRejected",
      reason:
        wire === "legacy"
          ? "Slack is busy. Try again in 60s"
          : "Slack is busy.",
      ...(wire === "metadata" ? { retryAfterSeconds: 60 } : {}),
      reconnect: false,
    });
    let attempts = 0;
    page.on("request", (request) => {
      if (DETAIL.test(request.url()) || COMMENTS.test(request.url())) {
        attempts += 1;
      }
    });
    const responses: number[] = [];
    page.on("response", (response) => {
      if (DETAIL.test(response.url()) || COMMENTS.test(response.url())) {
        responses.push(response.status());
      }
    });
    await open(page);
    await failures(page);
    await expect(
      pane(page).getByRole("button", { name: COOLDOWN })
    ).toHaveCount(4);
    for (const button of await pane(page)
      .getByRole("button", { name: RETRY })
      .all()) {
      await expect(button).toBeDisabled();
    }
    expect(requests).toHaveLength(2);
    expect(responses).toEqual([422, 422]);
    const initialAttempts = attempts;
    await screenshots(page, info, "busy");
    await page.clock.fastForward(30_000);
    await expect(
      pane(page).getByRole("button", { name: COOLDOWN })
    ).toHaveCount(4);
    expect(requests).toHaveLength(2);
    await page.clock.fastForward(30_000);
    await expect(
      pane(page).getByRole("button", { name: "Retry", exact: true })
    ).toHaveCount(4);
    expect(requests).toHaveLength(2);
    expect(attempts).toBe(initialAttempts);
    await retry(page);
    expect(responses).toEqual([422, 422, 200, 200]);
    await info.attach("hermetic-read-http-statuses", {
      body: JSON.stringify({
        intercepted: requests,
        initialAttempts,
        attempts,
        responses,
      }),
      contentType: "application/json",
    });
    await screenshots(page, info, "recovered");
  });
}

test("transient refresh failures preserve cached documents and comments but disable stale completion actions", async ({
  page,
}) => {
  await open(page);
  await healthy(page);
  const requests = await intercept(page, 422, {
    _tag: "ChatRejected",
    reason: "Slack is temporarily unavailable",
    reconnect: false,
  });
  await refresh(page);
  await failures(page, "Couldn’t refresh comments.");
  await expect(pane(page).getByRole("link", { name: DOCUMENT })).toBeVisible();
  await expect(pane(page).getByText(COMMENT, { exact: true })).toBeVisible();
  expect(requests).toHaveLength(2);
  await retry(page);
});

test("shared session loss redacts cached documents and comments until an explicit successful retry", async ({
  page,
}) => {
  await open(page);
  await healthy(page);
  const draft = "Keep this unsent recovery comment.";
  const composer = pane(page).getByRole("textbox", { name: "Add a comment…" });
  await composer.fill(draft);
  const requests = await intercept(page, 401, { _tag: "Unauthorized" });
  await refresh(page);
  for (const message of ERRORS) {
    await expect(pane(page).getByText(message, { exact: true })).toBeVisible();
  }
  await expect(
    pane(page).getByText("Comments aren’t available for this item.")
  ).toBeVisible();
  await expect(pane(page).getByRole("link", { name: DOCUMENT })).toHaveCount(0);
  await expect(pane(page).getByText(COMMENT, { exact: true })).toHaveCount(0);
  await expect(pane(page).getByText("No comments yet.")).toHaveCount(0);
  await expect(
    pane(page).getByRole("button", { name: "Mark done", exact: true })
  ).toBeDisabled();
  expect(requests.map(({ status }) => status)).toEqual([401, 401]);
  await expect(composer).toBeHidden();
  await retry(page);
  await expect(composer).toBeVisible();
  await expect(composer).toHaveText(draft);
});

for (const target of ["detail", "comments"] as const) {
  test(`a malformed 200 ${target} response is a visible read error, not an empty success`, async ({
    page,
  }) => {
    const pattern = target === "detail" ? DETAIL : COMMENTS;
    const responses: number[] = [];
    page.on("response", (response) => {
      if (pattern.test(response.url())) {
        responses.push(response.status());
      }
    });
    await page.route(pattern, async (route) => {
      const response = await route.fetch();
      expect(response.status()).toBe(200);
      const body = await response.json();
      await route.fulfill({
        response,
        json:
          target === "detail"
            ? { ...body, completion: "malformed" }
            : { ...body, messages: "malformed" },
      });
    });
    await open(page);
    if (target === "detail") {
      for (const message of ERRORS) {
        await expect(
          pane(page).getByText(message, { exact: true })
        ).toBeVisible();
      }
      await expect(
        pane(page).getByText(COMMENT, { exact: true })
      ).toBeVisible();
      await expect(pane(page).getByRole("button", { name: RETRY })).toHaveCount(
        3
      );
      await expect(
        pane(page).getByRole("button", { name: "Mark done", exact: true })
      ).toBeDisabled();
    } else {
      await expect(
        pane(page).getByText("Couldn’t load comments.")
      ).toBeVisible();
      await expect(
        pane(page).getByRole("link", { name: DOCUMENT })
      ).toBeVisible();
      await expect(pane(page).getByRole("button", { name: RETRY })).toHaveCount(
        1
      );
    }
    await expect(pane(page).getByText("No comments yet.")).toHaveCount(0);
    expect(responses).toEqual([200]);
    await page.unroute(pattern);
    await pane(page)
      .getByRole("button", { name: "Retry", exact: true })
      .first()
      .click();
    await healthy(page);
  });
}
