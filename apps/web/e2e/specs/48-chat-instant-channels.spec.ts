import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE, chatSidebar, openChat, prepareChat } from "../chat";
import {
  describeOpens,
  expectInstant,
  loadingIn,
  type Opened,
  openTimed,
  persistedCount,
} from "../instant";

const ALL_CHANNELS = "/w/chat?tab=all";
const PERSIST_TIMEOUT_MS = 20_000;
const PAGES_PATH = /\/v1\/chat\/workspaces\/[^/]+\/pages$/;
const MESSAGES_PATH = /\/v1\/chat\/conversations\/[^/]+\/messages$/;
const ROW_PARAMS = new Set(["tab", "open", "conversation"]);

const rowConversation = (href: string) => {
  const url = new URL(href, "http://x");
  const id =
    url.searchParams.get("open") ?? url.searchParams.get("conversation");
  return url.pathname === "/w/chat" &&
    id?.startsWith("chcv_") &&
    [...url.searchParams.keys()].every((key) => ROW_PARAMS.has(key))
    ? id
    : null;
};

interface Channel {
  readonly href: string;
  readonly messageIds: readonly string[];
}

type Preloaded = Map<string, readonly string[]>;

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

const recordPreloads = (page: Page) => {
  const preloaded: Preloaded = new Map();
  page.on("response", async (response) => {
    if (!PAGES_PATH.test(new URL(response.url()).pathname)) {
      return;
    }
    const body: {
      pages: { conversation: { id: string }; messages: { id: string }[] }[];
    } = await response.json();
    for (const { conversation, messages } of body.pages) {
      preloaded.set(
        conversation.id,
        messages.map(({ id }) => id)
      );
    }
  });
  return preloaded;
};

const recordNewestFetches = (page: Page) => {
  const seen: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (MESSAGES_PATH.test(url.pathname) && url.search === "") {
      seen.push(url.pathname);
    }
  });
  return seen;
};

const uniqueIds = (preloaded: Preloaded, conversationId: string) => {
  const elsewhere = new Set(
    [...preloaded]
      .filter(([id]) => id !== conversationId)
      .flatMap(([, ids]) => ids)
  );
  return (preloaded.get(conversationId) ?? []).filter(
    (id) => !elsewhere.has(id)
  );
};

const sidebarChannels = async (
  page: Page,
  preloaded: Preloaded
): Promise<readonly Channel[]> => {
  const hrefs = await chatSidebar(page)
    .locator("a[href]")
    .evaluateAll((links) => [
      ...new Set(links.map((link) => link.getAttribute("href") ?? "")),
    ]);
  return hrefs.flatMap((href) => {
    const conversationId = rowConversation(href);
    const messageIds =
      conversationId === null ? [] : uniqueIds(preloaded, conversationId);
    return messageIds.length === 0 ? [] : [{ href, messageIds }];
  });
};

const preloadedChannels = async (page: Page, preloaded: Preloaded) => {
  await expect
    .poll(async () => (await sidebarChannels(page, preloaded)).length, {
      message: "sidebar channels with a preloaded page",
    })
    .toBeGreaterThan(3);
  return sidebarChannels(page, preloaded);
};

const switchThrough = async (page: Page, channels: readonly Channel[]) => {
  const switches = new Map<string, Opened>();
  for (const { href, messageIds } of channels) {
    switches.set(
      rowConversation(href) ?? href,
      await openTimed(page, {
        click: `[data-design=chat-sidebar] a[href="${href}"]`,
        loading: loadingIn("main"),
        shown: messageIds.map((id) => `main [data-message="${id}"]`).join(),
      })
    );
  }
  return switches;
};

test("every sidebar channel opens from the preloaded page, with no fetch, no loading state and within budget", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const preloaded = recordPreloads(page);
  const fetched = recordNewestFetches(page);
  await openChat(page, ALL_CHANNELS);
  const channels = await preloadedChannels(page, preloaded);
  fetched.length = 0;
  const switches = await switchThrough(page, channels);
  info.annotations.push({
    type: "switch",
    description: `${channels.length} channels: ${describeOpens(switches)}`,
  });
  expect(fetched, "newest-page fetches while switching").toEqual([]);
  expectInstant(switches);
});

test("after a reload every channel paints from the device with the network for messages cut", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const preloaded = recordPreloads(page);
  await openChat(page, ALL_CHANNELS);
  const channels = await preloadedChannels(page, preloaded);
  await expect
    .poll(() => persistedCount(page, '"messages"'), {
      timeout: PERSIST_TIMEOUT_MS,
    })
    .toBeGreaterThanOrEqual(preloaded.size);
  await page.route(
    (url) => MESSAGES_PATH.test(url.pathname) || PAGES_PATH.test(url.pathname),
    (route) => route.abort()
  );
  await openChat(page, ALL_CHANNELS);
  const switches = await switchThrough(page, channels);
  info.annotations.push({
    type: "switch",
    description: `${channels.length} channels: ${describeOpens(switches)}`,
  });
  expectInstant(switches);
});
