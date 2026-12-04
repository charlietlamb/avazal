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
const THREAD_DETAIL = /\/v1\/mail\/(threads\/[^/?]+$|thread-details\?)/;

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
  { key: "list-header", selector: "header:has([data-pane-title])" },
  { key: "pills", selector: "nav[aria-label=Inbox]" },
];

const FIRST_DAY = "li:nth-child(-n+4)";

const listRows = (list: string): readonly Tracked[] => [
  { key: "row", selector: `ul[aria-label="${list}"] > ${FIRST_DAY}` },
];

test("thread list skeleton rows sit exactly where the loaded rows do", async ({
  page,
}) => {
  const release = await holdRequests(page, INBOX_LIST);
  await page.goto("/w/inbox?tab=updates");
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
  { key: "reader-bar", selector: "[data-design=reader-bar]" },
  {
    key: "reader-control",
    selector: "[data-design=reader-bar] :is(a, button)",
  },
  { key: "subject", selector: "[data-subject]" },
];

const LOADING_MESSAGES = "[data-skeleton] [data-messages]";

for (const [subject, tab] of [
  ["Launch date and depot rollout", "needs_reply"],
  ["Your weekly PostHog digest", "updates"],
] as const) {
  test(`thread skeleton for "${subject}" matches the loaded thread`, async ({
    page,
  }) => {
    const row = threadRow(page, subject);
    const release = await holdRequests(page, THREAD_DETAIL);
    await page.goto(`/w/inbox?tab=${tab}`);
    await expect(row).toBeVisible();
    await syntheticClick(row.getByRole("link"));
    await expect(page.locator(LOADING_MESSAGES)).toBeVisible();
    const skeleton = await boxesOf(page, READER);
    release();
    await expect(page.locator(LOADING_MESSAGES)).toHaveCount(0);
    const loaded = await boxesOf(page, READER);
    expectSameBoxes(skeleton, loaded, Object.keys(skeleton), (key) =>
      key.startsWith("subject")
    );
  });
}
