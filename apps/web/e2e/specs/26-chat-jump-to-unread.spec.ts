import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { SidebarPage } from "@avazal/schema/chat/api/read";
import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import { expect, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  chatSidebar,
  message,
  openChat,
  prepareChat,
} from "../chat";
import { expectNoShift, recordShifts, syntheticClick } from "../layout-shift";

const MARK_READ = /^Mark as read/;
const SEED_SCRIPT = fileURLToPath(
  new URL("../../../server/scripts/seed-chat.ts", import.meta.url)
);
const ROOT = fileURLToPath(new URL("../../../..", import.meta.url));
const NEWEST = "Bulk message 9999 about the Harbor export and pricing";
const LAST_READ = "Bulk message 9980 about the Harbor export and pricing";
const FIRST_UNREAD = "Bulk message 9981 about the Harbor export and pricing";
const UNREAD = 19;
const PAST_AUTO_READ_MS = 1500;
const LINE_AT_TOP_PX = 48;
const JUMP_PILL = /new messages since/;
const COUNT = /(\d+)$/;
const CHANNEL_LINK = /^load-10k/;
const DESIGN_LINK = /^design/;
const READ_REQUEST = "**/v1/realtime/read";

test.use({ storageState: CHAT_STATE });

const seedUnread = () =>
  execFileSync("bun", ["run", SEED_SCRIPT, "load"], {
    cwd: ROOT,
    env: process.env,
    stdio: "pipe",
  });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

test.beforeEach(() => {
  seedUnread();
});

const stream = (page: Page) => page.locator("section .overflow-y-auto").first();
const newLine = (page: Page) => stream(page).locator("[data-new-line]");
const readLine = (page: Page) => stream(page).locator("[data-read-line]");
const jumpPill = (page: Page) => page.getByRole("button", { name: JUMP_PILL });
const markRead = (page: Page) => page.getByRole("button", { name: MARK_READ });
const channelLink = (page: Page) =>
  chatSidebar(page).getByRole("link", { name: CHANNEL_LINK }).first();

const sidebarUnread = async (page: Page) =>
  Math.max(
    0,
    ...(await chatSidebar(page)
      .getByRole("link", { name: CHANNEL_LINK })
      .allInnerTexts()
      .then((texts) =>
        texts.map((text) => Number(text.trim().match(COUNT)?.[1] ?? 0))
      ))
  );

const savedUnread = async (page: Page) => {
  const connections = await page.request.get("/v1/chat/workspaces");
  expect(connections.ok()).toBe(true);
  const workspaces: readonly WorkspaceConnection[] = await connections.json();
  expect(workspaces).toHaveLength(1);
  await page.reload();
  const response = await page.request.get("/v1/chat/sidebar", {
    params: {
      workspaceId: workspaces[0]?.workspace.id ?? "",
      scope: "imported",
    },
  });
  expect(response.ok()).toBe(true);
  const { rows }: SidebarPage = await response.json();
  return rows.find((row) => row.conversation.name === "load-10k")?.unread;
};

const linesAround = (page: Page) =>
  newLine(page).evaluate((line) => {
    const row = line.closest("[data-index]") ?? line;
    return [
      row.previousElementSibling?.textContent ?? "",
      row.nextElementSibling?.textContent ?? "",
    ];
  });

const scrollBy = (page: Page, pixels: number) =>
  stream(page).evaluate((scroller, by) => {
    scroller.scrollTop += by;
  }, pixels);

const scrollToBottom = (page: Page) =>
  stream(page).evaluate((scroller) => {
    scroller.scrollTop = scroller.scrollHeight;
  });

const bottomGap = (page: Page) =>
  stream(page).evaluate(
    (scroller) =>
      scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight
  );

const streamTop = (page: Page) =>
  stream(page).evaluate((scroller) =>
    Math.round(scroller.getBoundingClientRect().top)
  );

const lineTop = (page: Page) =>
  newLine(page)
    .or(readLine(page))
    .evaluate((line) => Math.round(line.getBoundingClientRect().top));

test("a backlog taller than the screen opens at the New line and reads as you scroll down", async ({
  page,
}) => {
  await recordShifts(page);
  await openChat(page);
  await channelLink(page).click();

  await test.step("opens at the New line, not the bottom", async () => {
    await expect(newLine(page)).toBeInViewport();
    await expect(message(page, FIRST_UNREAD)).toBeInViewport();
    expect(await bottomGap(page), "opened above the bottom").toBeGreaterThan(
      100
    );
    expect(
      (await lineTop(page)) - (await streamTop(page)),
      "the New line sits at the top with the unread below it"
    ).toBeLessThan(LINE_AT_TOP_PX);
    await expect(jumpPill(page)).toBeHidden();
    const [above, below] = await linesAround(page);
    expect(above).toContain(LAST_READ);
    expect(below).toContain(FIRST_UNREAD);
    await page.screenshot({ path: test.info().outputPath("opened.png") });
  });

  await test.step("what you have seen is read, the rest stays unread", async () => {
    await expect.poll(() => sidebarUnread(page)).toBeLessThan(UNREAD);
    const left = await sidebarUnread(page);
    expect(left, "messages below the screen stay unread").toBeGreaterThan(0);
  });

  await test.step("the New line holds its place while you read through", async () => {
    const before = await lineTop(page);
    const step = Math.floor((await bottomGap(page)) / 2);
    await scrollBy(page, step);
    await page.waitForTimeout(PAST_AUTO_READ_MS);
    expect(await lineTop(page)).toBe(before - step);
    await expect(newLine(page)).toHaveCount(1);
    const [, below] = await linesAround(page);
    expect(below).toContain(FIRST_UNREAD);
  });

  await test.step("reaching the bottom reads the rest without moving the stream", async () => {
    await scrollToBottom(page);
    await expectNoShift(page, "clearing the New line", async () => {
      await expect(newLine(page)).toHaveCount(0);
      await expect.poll(() => sidebarUnread(page)).toBe(0);
    });
    await expect(readLine(page)).toHaveCount(1);
    await page.screenshot({ path: test.info().outputPath("read.png") });
  });

  await test.step("a reload after reading shows no line and lands at the bottom", async () => {
    await page.reload();
    await expect(message(page, NEWEST)).toBeInViewport();
    await page.waitForTimeout(PAST_AUTO_READ_MS);
    await expect(newLine(page)).toHaveCount(0);
    await expect(readLine(page)).toHaveCount(0);
    await expect(jumpPill(page)).toBeHidden();
  });
});

test("leaving part way keeps the unread rest for next time", async ({
  page,
}) => {
  await openChat(page);
  await channelLink(page).click();
  await expect(newLine(page)).toBeInViewport();
  await expect.poll(() => sidebarUnread(page)).toBeLessThan(UNREAD);
  await page.waitForTimeout(PAST_AUTO_READ_MS);
  const left = await sidebarUnread(page);
  expect(left).toBeGreaterThan(0);
  await chatSidebar(page)
    .getByRole("link", { name: DESIGN_LINK })
    .first()
    .click();
  expect(await savedUnread(page)).toBe(left);
});

test("Mark read on the pill clears the divider without scrolling", async ({
  page,
}) => {
  await recordShifts(page);
  await openChat(page);
  const href = await channelLink(page).getAttribute("href");
  const params = new URL(href ?? "/", page.url()).searchParams;
  const conversation = params.get("conversation") ?? params.get("open");
  expect(conversation).not.toBeNull();
  const conversationHref = `/w/chat?conversation=${conversation}`;
  const loaded = page.waitForResponse((response) => {
    const path = new URL(response.url()).pathname;
    return path.endsWith("/messages") && path.includes(conversation ?? "");
  });
  await page.route(READ_REQUEST, (route) => route.abort());
  await page.goto(conversationHref);
  const { messages } = (await (await loaded).json()) as {
    readonly messages: readonly { readonly id: string }[];
  };
  const [newest] = messages
    .map((entry) => entry.id)
    .sort((a, b) => Number(b) - Number(a));
  await openChat(page, `${conversationHref}&message=${newest}`);
  await expect(message(page, NEWEST)).toBeInViewport();
  await expect(jumpPill(page)).toBeVisible();
  await page.unroute(READ_REQUEST);
  await expectNoShift(page, "Mark as read", async () => {
    await syntheticClick(markRead(page));
    await expect(newLine(page)).toHaveCount(0);
    await expect(jumpPill(page)).toBeHidden();
  });
  await expect(message(page, NEWEST)).toBeInViewport();
  await page.screenshot({ path: test.info().outputPath("pill-hidden.png") });
  await expect.poll(() => sidebarUnread(page)).toBe(0);
});
