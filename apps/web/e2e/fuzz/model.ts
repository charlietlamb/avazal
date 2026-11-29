import { expect, type Locator, type Page } from "@playwright/test";
import { expectRowsPainted } from "../paint";
import type { Rng } from "./rng";

export interface SentMessage {
  readonly conversation: string;
  deleted: boolean;
  readonly thread: boolean;
  readonly token: string;
}

export interface Fuzz {
  readonly errors: string[];
  readonly log: string[];
  offline: boolean;
  readonly page: Page;
  readonly peer: Page;
  readonly rng: Rng;
  readonly seed: number;
  readonly sent: Map<string, SentMessage>;
  serial: number;
}

const SKELETON_WAIT_MS = 10_000;
const SEEDED_WITHOUT_SLACK =
  /\/files\/F0[A-Z]+$|^\/v1\/links\/icon$|^\/v1\/documents\/slack\/connect$/;
const RESOURCE_FAILURE = /^Failed to load resource/;
const COMPOSER_WAIT_MS = 5000;
const MESSAGE_PAGE_MAX = 200;
const MAIN_COMPOSER = /^(Message |Jot something down)/;
const OFFLINE_NOISE =
  /ERR_INTERNET_DISCONNECTED|Failed to fetch|NetworkError|ERR_NETWORK_CHANGED|WebSocket/;

export const tokenFor = (fuzz: Fuzz) => {
  fuzz.serial += 1;
  return `fz${fuzz.seed}x${fuzz.serial}q`;
};

interface StoredMessage {
  readonly content: unknown;
  readonly deletedAt: string | null;
  readonly id: string;
  readonly sentAt: string;
}

interface StoredPage {
  readonly hasOlder: boolean;
  readonly messages: readonly StoredMessage[];
}

const storedPage = async (
  page: Page,
  conversation: string,
  before: string | undefined
) => {
  const url = new URL(
    `/v1/chat/conversations/${conversation}/messages`,
    page.url()
  );
  url.searchParams.set("limit", String(MESSAGE_PAGE_MAX));
  if (before !== undefined) {
    url.searchParams.set("before", before);
  }
  const response = await page.request.get(url.toString());
  expect(response.status(), `messages of ${conversation}`).toBe(200);
  return (await response.json()) as StoredPage;
};

export const storedMessages = async (page: Page, conversation: string) => {
  const stored: StoredMessage[] = [];
  let before: string | undefined;
  for (;;) {
    const { hasOlder, messages } = await storedPage(page, conversation, before);
    stored.push(...messages);
    const oldest = messages.reduce<StoredMessage | undefined>(
      (first, item) =>
        first === undefined || item.sentAt < first.sentAt ? item : first,
      undefined
    );
    if (!hasOlder || oldest === undefined || oldest.id === before) {
      break;
    }
    before = oldest.id;
  }
  return stored
    .filter((item) => item.deletedAt === null)
    .map((item) => JSON.stringify(item.content));
};

export const storedCount = async (
  page: Page,
  conversation: string,
  token: string
) =>
  (await storedMessages(page, conversation)).filter((content) =>
    content.includes(token)
  ).length;

export const currentConversation = (page: Page) =>
  new URL(page.url()).searchParams.get("conversation");

export const stream = (page: Page): Locator =>
  page
    .locator("section .overflow-y-auto")
    .filter({ has: page.getByRole("article") })
    .first();

export const threadPane = (page: Page): Locator =>
  page.getByRole("complementary").filter({ hasText: "Thread" });

export const mainComposer = (page: Page): Locator =>
  page.locator("section").getByRole("textbox", { name: MAIN_COMPOSER });

export const watchErrors = (fuzz: Fuzz, page: Page) => {
  page.on("pageerror", (error) =>
    fuzz.errors.push(`pageerror: ${error.message}`)
  );
  page.on("console", (entry) => {
    if (entry.type() !== "error") {
      return;
    }
    const text = entry.text();
    if (
      RESOURCE_FAILURE.test(text) ||
      (fuzz.offline && OFFLINE_NOISE.test(text))
    ) {
      return;
    }
    fuzz.errors.push(`console: ${text}`);
  });
  page.on("response", (response) => {
    const path = new URL(response.url()).pathname;
    if (response.status() >= 400 && !SEEDED_WITHOUT_SLACK.test(path)) {
      const request = response.request();
      fuzz.errors.push(
        `http ${response.status()} ${request.method()} ${path} ${request.postData()?.slice(0, 200) ?? ""}`
      );
    }
  });
};

export const composerReady = async (box: Locator) => {
  try {
    await box.waitFor({ timeout: COMPOSER_WAIT_MS });
    return true;
  } catch {
    return false;
  }
};

const tokenCounts = (scope: Locator) =>
  scope.getByRole("article").evaluateAll((rows) => {
    const counts: Record<string, number> = {};
    for (const row of rows) {
      const seen = new Set(row.textContent?.match(/fz\d+x\d+q/g) ?? []);
      for (const token of seen) {
        counts[token] = (counts[token] ?? 0) + 1;
      }
    }
    return counts;
  });

const expectNoDuplicates = async (scope: Locator, label: string) => {
  if ((await scope.count()) === 0) {
    return;
  }
  const counts = await tokenCounts(scope);
  const duplicated = Object.entries(counts).filter(([, count]) => count > 1);
  expect(duplicated, `${label} shows a message more than once`).toEqual([]);
};

export const checkInvariants = async (fuzz: Fuzz) => {
  const { page } = fuzz;
  expect(fuzz.errors, "console errors").toEqual([]);
  await expectNoDuplicates(stream(page), "the stream");
  await expectNoDuplicates(threadPane(page), "the thread pane");
  const deleted = [...fuzz.sent.values()].filter((sent) => sent.deleted);
  await expect(
    page.locator("section [data-skeleton]"),
    "the stream finished loading"
  ).toHaveCount(0, { timeout: SKELETON_WAIT_MS });
  if ((await stream(page).count()) > 0) {
    const counts = await tokenCounts(stream(page));
    const ghosts = deleted.filter((sent) => (counts[sent.token] ?? 0) > 0);
    expect(
      ghosts.map((sent) => sent.token),
      "deleted messages still shown"
    ).toEqual([]);
    await expectRowsPainted(page);
  }
};
