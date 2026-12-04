import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { settle } from "../layout-shift";

const SAVED_MS = 6000;
const QUIET_MS = 4000;
const THREAD_GET = /^GET \/v1\/mail\/threads\/([^/?]+)$/;
const LIST_GET = /^GET \/v1\/mail\/threads\?/;

const rows = (page: Page) => page.locator("[data-thread]");
const row = (page: Page, id: string) => page.locator(`[data-thread="${id}"]`);

const threadIds = (page: Page, unread: boolean) =>
  rows(page).evaluateAll(
    (elements, wanted) =>
      elements
        .filter((element) => element.hasAttribute("data-unread") === wanted)
        .map((element) => element.getAttribute("data-thread") ?? ""),
    unread
  );

const openInbox = async (context: BrowserContext) => {
  const page = await context.newPage();
  const seen: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith("/v1/mail/")) {
      seen.push(`${request.method()} ${url.pathname}${url.search}`);
    }
  });
  await page.goto("/w/inbox?tab=needs_reply");
  await expect(rows(page).first()).toBeVisible();
  await settle(page);
  await page.waitForTimeout(QUIET_MS);
  return { page, seen };
};

const threadGets = (seen: readonly string[]) =>
  seen.flatMap((line) => {
    const id = THREAD_GET.exec(line)?.[1];
    return id === undefined ? [] : [id];
  });

const writes = (seen: readonly string[]) =>
  seen.filter((line) => !line.startsWith("GET"));

test("reopening resumes cached mail, refetches only what changed and marks nothing read", async ({
  page: blank,
}) => {
  test.setTimeout(120_000);
  const context = blank.context();
  await blank.close();
  const first = await openInbox(context);
  await first.page.waitForTimeout(SAVED_MS);
  const unread = await threadIds(first.page, true);
  const [unchanged, changed] = await threadIds(first.page, false);
  expect(unread.length).toBeGreaterThan(0);
  expect(changed).toBeDefined();
  await first.page.close();

  const idle = await openInbox(context);
  expect(writes(idle.seen)).toEqual([]);
  expect(idle.seen.filter((line) => LIST_GET.test(line))).toEqual([]);
  expect(idle.seen.filter((line) => line.includes("thread-details"))).toEqual(
    []
  );
  expect(idle.seen.filter((line) => line.includes("events/list"))).toEqual([]);
  expect(threadGets(idle.seen)).toEqual([]);
  await idle.page.waitForTimeout(SAVED_MS);
  await idle.page.close();

  for (const action of ["markUnread", "markRead"]) {
    const response = await context.request.post(
      `/v1/mail/threads/${changed}/actions`,
      { data: { action } }
    );
    expect(response.ok()).toBe(true);
  }

  const { page, seen } = await openInbox(context);
  expect(writes(seen)).toEqual([]);
  expect(seen.filter((line) => line.includes("events/list"))).toHaveLength(1);
  expect(seen.filter((line) => line.includes("thread-details"))).toEqual([]);
  expect(threadGets(seen)).toEqual([]);
  expect(await threadIds(page, true)).toEqual(unread);

  await row(page, unchanged ?? "").click();
  await expect(page).toHaveURL(new RegExp(`thread=${unchanged}`));
  await page.keyboard.press("Escape");
  await row(page, changed ?? "").click();
  await expect(page).toHaveURL(new RegExp(`thread=${changed}`));
  await expect.poll(() => threadGets(seen)).toEqual([changed]);
});
