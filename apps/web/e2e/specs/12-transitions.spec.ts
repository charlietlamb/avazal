import { expect, test } from "@playwright/test";
import { settle, syntheticClick } from "../layout-shift";
import { newestBody, threadRow } from "../support";
import {
  movementsAfterAppearing,
  startFrames,
  stopFrames,
  type Tracked,
} from "../transitions";

const THREAD: readonly Tracked[] = [
  { key: "subject", selector: "[data-subject]" },
  { key: "header", selector: "article[data-message] header" },
  { key: "footer", selector: "[data-footer]" },
];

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
