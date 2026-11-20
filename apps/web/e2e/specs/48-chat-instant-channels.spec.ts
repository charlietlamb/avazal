import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE, chatSidebar, openChat, prepareChat } from "../chat";

const ALL_CHANNELS = "/chat?tab=all";
const SWITCH_BUDGET_MS = 300;
const SWITCH_GIVE_UP_MS = 5000;
const PERSIST_TIMEOUT_MS = 20_000;
const PAGES_PATH = /\/v1\/chat\/workspaces\/[^/]+\/pages$/;
const MESSAGES_PATH = /\/v1\/chat\/conversations\/[^/]+\/messages$/;
const ROW_PARAMS = new Set(["tab", "open", "conversation"]);
const LOADING = [
  "main [role=status]",
  "main [aria-busy=true]",
  "main [data-skeleton]",
  "main .animate-spin",
].join(", ");

const rowConversation = (href: string) => {
  const url = new URL(href, "http://x");
  const id =
    url.searchParams.get("open") ?? url.searchParams.get("conversation");
  return url.pathname === "/chat" &&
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

interface Switch {
  readonly loading: string | null;
  readonly ms: number;
}

const switchTo = (page: Page, { href, messageIds }: Channel) =>
  page.evaluate(
    ({ giveUpMs, href, loadingSelector, messageIds }) =>
      new Promise<Switch>((resolve) => {
        const wanted = new Set(messageIds);
        const link = [
          ...document.querySelectorAll<HTMLAnchorElement>(
            "[data-design=chat-sidebar] a[href]"
          ),
        ].find((anchor) => anchor.getAttribute("href") === href);
        let loading: string | null = null;
        const observer = new MutationObserver(() => {
          loading ??=
            document.querySelector(loadingSelector)?.outerHTML.slice(0, 160) ??
            null;
        });
        observer.observe(document.body, {
          attributes: true,
          childList: true,
          subtree: true,
        });
        const started = performance.now();
        link?.click();
        const check = () => {
          const elapsed = performance.now() - started;
          const shown = [
            ...document.querySelectorAll<HTMLElement>("main [data-message]"),
          ].some((row) => wanted.has(row.dataset.message ?? ""));
          if (shown || elapsed > giveUpMs) {
            observer.disconnect();
            resolve({
              ms: shown ? elapsed : Number.POSITIVE_INFINITY,
              loading,
            });
            return;
          }
          requestAnimationFrame(check);
        };
        check();
      }),
    {
      giveUpMs: SWITCH_GIVE_UP_MS,
      href,
      loadingSelector: LOADING,
      messageIds,
    }
  );

const switchThrough = async (page: Page, channels: readonly Channel[]) => {
  const switches = new Map<string, Switch>();
  for (const channel of channels) {
    switches.set(channel.href, await switchTo(page, channel));
  }
  return switches;
};

const expectInstant = (switches: ReadonlyMap<string, Switch>) => {
  const summary = describeSwitches(switches);
  expect(
    [...switches.values()].flatMap(({ loading }) => loading ?? []),
    `loading indicators while switching: ${summary}`
  ).toEqual([]);
  expect(
    Math.max(...[...switches.values()].map(({ ms }) => ms)),
    summary
  ).toBeLessThan(SWITCH_BUDGET_MS);
};

const persistedPages = (page: Page) =>
  page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("avazal-device-cache", 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const manifest = await new Promise<{ hashes?: string[] } | undefined>(
      (resolve) => {
        const request = database
          .transaction("entries")
          .objectStore("entries")
          .get(`cache:${localStorage.getItem("avazal:device-user")}`);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(undefined);
      }
    );
    return (manifest?.hashes ?? []).filter((hash) =>
      hash.includes('"messages"')
    ).length;
  });

const describeSwitches = (switches: ReadonlyMap<string, Switch>) =>
  [...switches]
    .map(
      ([href, { ms, loading }]) =>
        `${rowConversation(href)} ${ms.toFixed(0)}ms${loading === null ? "" : " (loading shown)"}`
    )
    .join(", ");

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
    description: `${channels.length} channels: ${describeSwitches(switches)}`,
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
    .poll(() => persistedPages(page), { timeout: PERSIST_TIMEOUT_MS })
    .toBeGreaterThanOrEqual(preloaded.size);
  await page.route(
    (url) => MESSAGES_PATH.test(url.pathname) || PAGES_PATH.test(url.pathname),
    (route) => route.abort()
  );
  await openChat(page, ALL_CHANNELS);
  const switches = await switchThrough(page, channels);
  info.annotations.push({
    type: "switch",
    description: `${channels.length} channels: ${describeSwitches(switches)}`,
  });
  expectInstant(switches);
});
