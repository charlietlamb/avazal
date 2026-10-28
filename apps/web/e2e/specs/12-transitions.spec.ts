import { expect, type Page, test } from "@playwright/test";
import { settle, syntheticClick } from "../layout-shift";
import { newestBody, threadRow } from "../support";
import {
  changeFrames,
  movementsAfterAppearing,
  startFrames,
  stopFrames,
  type Tracked,
} from "../transitions";

const MORE_MESSAGES = /more messages/;
const THREAD: readonly Tracked[] = [
  { key: "subject", selector: "article h1" },
  { key: "participants", selector: "article [data-participants]" },
  { key: "row", selector: "article button[data-message]" },
  { key: "header", selector: "article section[data-message] > header" },
  { key: "footer", selector: "article [data-footer]" },
];

const MESSAGES: readonly Tracked[] = [
  { key: "message", selector: "article [data-message]" },
  { key: "footer", selector: "article [data-footer]" },
];

const openLongThread = async (page: Page) => {
  await page.goto("/inbox?tab=needs_reply");
  await syntheticClick(
    threadRow(page, "Launch date and depot rollout").getByRole("link")
  );
  await expect(page.locator("article [data-footer]")).toBeVisible();
  await settle(page);
};

for (const [subject, tab] of [
  ["Launch date and depot rollout", "needs_reply"],
  ["Your weekly PostHog digest", "updates"],
] as const) {
  test(`opening "${subject}" paints every block once, in place`, async ({
    page,
  }) => {
    await page.goto(`/inbox?tab=${tab}`);
    const row = threadRow(page, subject);
    await expect(row).toBeVisible();
    await startFrames(page, THREAD);
    await syntheticClick(row.getByRole("link"));
    await expect(newestBody(page)).toBeVisible();
    await settle(page);
    const frames = await stopFrames(page);
    expect(movementsAfterAppearing(frames)).toEqual([]);
  });
}

test("expanding a message keeps the clicked row still and moves the rest once", async ({
  page,
}) => {
  await openLongThread(page);
  await page.getByRole("button", { name: MORE_MESSAGES }).click();
  await settle(page);
  const target = page.locator("article button[data-message]").nth(1);
  const id = await target.getAttribute("data-message");
  const above = await page
    .locator("article [data-message]")
    .evaluateAll((elements, clicked) => {
      const index = elements.findIndex(
        (element) => element.getAttribute("data-message") === clicked
      );
      return elements
        .slice(0, index)
        .map((element) => element.getAttribute("data-message"));
    }, id);
  await startFrames(page, MESSAGES);
  await target.click();
  await expect(page.locator(`section[data-message="${id}"]`)).toBeVisible();
  await settle(page);
  const frames = await stopFrames(page);
  const clickedKey = `message:${id}`;
  const clickedTops = new Set(
    frames.flatMap((frame) => {
      const value = frame[clickedKey];
      return value ? [value[0]] : [];
    })
  );
  expect(clickedTops.size, "the clicked message never moves").toBe(1);
  expect(
    movementsAfterAppearing(frames, (key) => {
      if (key === clickedKey) {
        return 1;
      }
      return above.some((message) => key === `message:${message}`) ? 0 : 1;
    })
  ).toEqual([]);
  const moves = new Set(
    Object.keys(frames.at(-1) ?? {})
      .filter((key) => key !== clickedKey)
      .flatMap((key) => changeFrames(frames, key))
  );
  expect(
    moves.size,
    "everything below moves in the same frame"
  ).toBeLessThanOrEqual(1);
});

test("collapsing a message keeps its header still", async ({ page }) => {
  await openLongThread(page);
  const target = page.locator("article button[data-message]").first();
  const id = await target.getAttribute("data-message");
  await target.click();
  const section = page.locator(`section[data-message="${id}"]`);
  await expect(section).toBeVisible();
  await settle(page);
  await startFrames(page, MESSAGES);
  await section.locator("header button").click();
  await expect(page.locator(`button[data-message="${id}"]`)).toBeVisible();
  await settle(page);
  const frames = await stopFrames(page);
  const tops = new Set(
    frames.flatMap((frame) => {
      const value = frame[`message:${id}`];
      return value ? [value[0]] : [];
    })
  );
  expect(tops.size, "the collapsed message never moves").toBe(1);
  expect(movementsAfterAppearing(frames, () => 1)).toEqual([]);
});
