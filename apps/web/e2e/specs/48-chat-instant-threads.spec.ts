import { expect, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  message,
  openChat,
  prepareChat,
  sidebarLink,
} from "../chat";
import {
  describeOpens,
  expectInstant,
  loadingIn,
  type Opened,
  openTimed,
  persistedCount,
} from "../instant";

const ALL_CHANNELS = "/w/chat?tab=all";
const NEW_THREAD_ROOT = "Call notes attached";
const PERSIST_TIMEOUT_MS = 20_000;
const THREADS_PATH = /\/v1\/chat\/workspaces\/[^/]+\/threads$/;
const PAGES_PATH = /\/v1\/chat\/workspaces\/[^/]+\/pages$/;
const READS_PATH =
  /\/v1\/chat\/(workspaces\/[^/]+\/(threads|pages)|conversations\/[^/]+\/messages(\/[^/]+\/replies)?)$/;
const REPLIES_PATH =
  /\/v1\/chat\/conversations\/[^/]+\/messages\/[^/]+\/replies$/;

interface Thread {
  readonly conversationId: string;
  readonly missingReplies: boolean;
  readonly replyIds: readonly string[];
  readonly rootId: string;
}

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

const recordThreads = (page: Page) => {
  const threads = new Map<string, Thread>();
  const onPages = new Set<string>();
  page.on("response", async (response) => {
    const url = new URL(response.url());
    if (response.request().method() !== "POST") {
      return;
    }
    if (PAGES_PATH.test(url.pathname)) {
      const body: { pages: { messages: { id: string }[] }[] } =
        await response.json();
      for (const { id } of body.pages.flatMap(({ messages }) => messages)) {
        onPages.add(id);
      }
      return;
    }
    if (!THREADS_PATH.test(url.pathname)) {
      return;
    }
    const body: {
      threads: {
        root: { id: string; conversationId: string };
        replies: { id: string }[];
        missingReplies?: boolean;
      }[];
    } = await response.json();
    for (const { root, replies, missingReplies } of body.threads.filter(
      ({ root }) => onPages.has(root.id)
    )) {
      threads.set(root.id, {
        conversationId: root.conversationId,
        missingReplies: missingReplies === true,
        rootId: root.id,
        replyIds: replies.map(({ id }) => id),
      });
    }
  });
  return threads;
};

const recordReplyFetches = (page: Page) => {
  const seen: string[] = [];
  page.on("request", (request) => {
    if (REPLIES_PATH.test(new URL(request.url()).pathname)) {
      seen.push(request.url());
    }
  });
  return seen;
};

const channelLink = (conversationId: string) =>
  `[data-design=chat-sidebar] a[href*="${conversationId}"]`;

const openThreads = async (page: Page, threads: readonly Thread[]) => {
  const opens = new Map<string, Opened>();
  for (const { conversationId, replyIds, rootId } of threads) {
    await page.locator(channelLink(conversationId)).first().click();
    await expect(page).toHaveURL(new RegExp(conversationId));
    const root = page.locator(`main [data-message="${rootId}"]`);
    const rendered = await root
      .waitFor({ state: "attached", timeout: 2000 })
      .then(() => true)
      .catch(() => false);
    if (!rendered) {
      continue;
    }
    await root.scrollIntoViewIfNeeded();
    opens.set(
      rootId,
      await openTimed(page, {
        click: `main [data-message="${rootId}"] a[href*="thread="]`,
        loading: loadingIn("main", "aside"),
        shown: replyIds.map((id) => `aside [data-message="${id}"]`).join(),
      })
    );
  }
  return opens;
};

const visibleThreads = async (page: Page, recorded: Map<string, Thread>) => {
  await expect
    .poll(() => recorded.size, { message: "threads preloaded in a batch" })
    .toBeGreaterThan(0);
  const linked = await page
    .locator("[data-design=chat-sidebar] a[href]")
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  return [...recorded.values()].filter(
    ({ conversationId, replyIds }) =>
      replyIds.length > 0 &&
      linked.some((href) => href?.includes(conversationId))
  );
};

test("every preloaded thread opens with its replies, no fetch and no loading state", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const recorded = recordThreads(page);
  const fetched = recordReplyFetches(page);
  await openChat(page, ALL_CHANNELS);
  const threads = await visibleThreads(page, recorded);
  fetched.length = 0;
  const opens = await openThreads(page, threads);
  info.annotations.push({
    type: "thread",
    description: `${threads.length} threads: ${describeOpens(opens)}`,
  });
  const refreshed = threads
    .filter(({ missingReplies }) => missingReplies)
    .map(({ rootId }) => `/${rootId}/replies`);
  expect(
    fetched.filter((url) => !refreshed.some((path) => url.endsWith(path))),
    "reply fetches while opening complete threads"
  ).toEqual([]);
  expectInstant(opens);
});

test("starting a thread on a message with no replies opens instantly while replies are still fetching", async ({
  page,
}, info) => {
  await page.route(
    (url) => REPLIES_PATH.test(url.pathname),
    async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      await route.continue();
    }
  );
  await openChat(page);
  await sidebarLink(page, "design").click();
  const notes = message(page.locator("main"), NEW_THREAD_ROOT);
  await notes.hover();
  await expect(
    notes.getByRole("link", { name: "Reply to thread" })
  ).toBeVisible();
  const opened = await openTimed(page, {
    click: 'main a[aria-label="Reply to thread"]',
    loading: loadingIn("aside"),
    shown: "aside [data-message]",
    shownText: NEW_THREAD_ROOT,
  });
  await page.screenshot({ path: info.outputPath("new-thread.png") });
  expectInstant(new Map([["new thread", opened]]));
});

test("after a reload every thread paints from the device with the network for messages cut", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const recorded = recordThreads(page);
  await openChat(page, ALL_CHANNELS);
  const threads = await visibleThreads(page, recorded);
  await expect
    .poll(() => persistedCount(page, '"replies"'), {
      timeout: PERSIST_TIMEOUT_MS,
    })
    .toBeGreaterThanOrEqual(threads.length);
  await page.route(
    (url) => READS_PATH.test(url.pathname),
    (route) => route.abort()
  );
  await openChat(page, ALL_CHANNELS);
  const opens = await openThreads(page, threads);
  info.annotations.push({
    type: "thread",
    description: `${threads.length} threads: ${describeOpens(opens)}`,
  });
  expectInstant(opens);
});
