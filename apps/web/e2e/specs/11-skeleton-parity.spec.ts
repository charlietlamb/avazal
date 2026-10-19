import { expect, test } from "@playwright/test";
import { syntheticClick } from "../layout-shift";
import { threadRow } from "../support";
import {
  type Box,
  type Boxes,
  boxesOf,
  holdRequests,
  type Tracked,
} from "../transitions";

const INBOX_LIST = /\/v1\/mail\/threads\?/;
const THREAD_DETAIL = /\/v1\/mail\/threads\/[^/?]+$/;

const boxShape = (box: Box | undefined, withWidth: boolean) =>
  withWidth
    ? { x: box?.x, y: box?.y, width: box?.width, height: box?.height }
    : { x: box?.x, y: box?.y, height: box?.height };

const expectSameBoxes = (
  skeleton: Boxes,
  loaded: Boxes,
  keys: readonly string[],
  textWidth: (key: string) => boolean = () => false
) => {
  expect(keys.length).toBeGreaterThan(0);
  for (const key of keys) {
    const withWidth = !textWidth(key);
    expect(boxShape(loaded[key], withWidth), `${key} keeps its box`).toEqual(
      boxShape(skeleton[key], withWidth)
    );
  }
};

const LIST_CHROME: readonly Tracked[] = [
  { key: "list-header", selector: "aside > header" },
  { key: "tab", selector: "nav[aria-label=Inbox] a" },
];

const listRows = (list: string): readonly Tracked[] => [
  { key: "row", selector: `ul[aria-label="${list}"] > li` },
  { key: "row-line", selector: `ul[aria-label="${list}"] > li > * > span` },
];

test("thread list skeleton rows sit exactly where the loaded rows do", async ({
  page,
}) => {
  const release = await holdRequests(page, INBOX_LIST);
  await page.goto("/inbox?tab=updates");
  await expect(page.locator("ul[aria-label='Loading threads']")).toBeVisible();
  const skeleton = await boxesOf(page, [
    ...LIST_CHROME,
    ...listRows("Loading threads"),
  ]);
  release();
  await expect(page.locator("ul[data-view='tab:updates']")).toBeVisible();
  const loaded = await boxesOf(page, [...LIST_CHROME, ...listRows("Threads")]);
  expectSameBoxes(skeleton, loaded, Object.keys(skeleton), (key) =>
    key.startsWith("row-line")
  );
});

const READER: readonly Tracked[] = [
  { key: "reader-bar", selector: "main > section > header" },
  { key: "reader-control", selector: "main > section > header :is(a, button)" },
  { key: "subject", selector: "article h1" },
  { key: "participants", selector: "article [data-participants]" },
  { key: "messages", selector: "article [data-messages]" },
  { key: "message-row", selector: "[data-messages] > button" },
  { key: "message-header", selector: "[data-messages] > section > header" },
  { key: "newest-header", selector: "section[data-newest] > header" },
  { key: "newest-body-top", selector: "section[data-newest] > header + div" },
];

for (const [subject, tab] of [
  ["Launch date and depot rollout", "needs_reply"],
  ["Your weekly PostHog digest", "updates"],
] as const) {
  test(`thread skeleton for "${subject}" matches the loaded thread`, async ({
    page,
  }) => {
    const row = threadRow(page, subject);
    await page.goto(`/inbox?tab=${tab}`);
    await expect(row).toBeVisible();
    const release = await holdRequests(page, THREAD_DETAIL);
    await syntheticClick(row);
    await expect(page.locator("article [data-skeleton]")).toBeVisible();
    const skeleton = await boxesOf(page, READER);
    release();
    await expect(page.locator("article [data-skeleton]")).toHaveCount(0);
    const loaded = await boxesOf(page, READER);
    const keys = Object.keys(skeleton).filter(
      (key) =>
        !(key.startsWith("messages") || key.startsWith("newest-body-top"))
    );
    expectSameBoxes(skeleton, loaded, keys, (key) =>
      key.startsWith("participants")
    );
    for (const key of Object.keys(skeleton).filter(
      (candidate) =>
        candidate.startsWith("messages") ||
        candidate.startsWith("newest-body-top")
    )) {
      expect(loaded[key]?.y, `${key} starts where the skeleton did`).toBe(
        skeleton[key]?.y
      );
    }
  });
}
