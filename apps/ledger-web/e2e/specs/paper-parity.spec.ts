import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { BOARDS } from "../boards";
import { openBoard, openLedger } from "../support/ledger-page";
import { pixelDiff, type Region, sideBySide } from "../support/pixel-diff";

const MAX_DIFF = 0.000_02;

const ALLOWANCES: Readonly<
  Record<string, { readonly region: Region; readonly reason: string }>
> = {
  "02a-chains": {
    region: { x: 1268, y: 388, width: 60, height: 28 },
    reason:
      "Paper draws the Shipped row's three avatars side by side while every other row overlaps them by 3px; the app overlaps them consistently",
  },
};

const resultsDir = new URL("../.parity/", import.meta.url).pathname;
const only = process.env.BOARD;

for (const board of BOARDS) {
  const paperFile = new URL(`../paper/${board.slug}.tsx`, import.meta.url);
  const allowance = ALLOWANCES[board.slug];

  test(`${board.name} matches Paper`, async ({ page }) => {
    test.skip(!existsSync(paperFile), "board not exported yet");
    test.skip(Boolean(only) && only !== board.slug, "filtered");
    if (allowance) {
      test.info().annotations.push({
        type: "allowance",
        description: allowance.reason,
      });
    }

    await openBoard(page, board.slug);
    const reference = await page.screenshot();

    await openLedger(page, board.path, board.fixture);
    await board.prepare?.(page);
    const actual = await page.screenshot({ animations: "disabled" });

    const diff = pixelDiff(reference, actual, allowance?.region);
    const dir = `${resultsDir}${board.slug}/`;
    mkdirSync(dir, { recursive: true });
    writeFileSync(`${dir}paper.png`, reference);
    writeFileSync(`${dir}app.png`, actual);
    writeFileSync(`${dir}diff.png`, diff.image);
    writeFileSync(`${dir}side-by-side.png`, sideBySide(reference, actual));
    writeFileSync(
      `${dir}result.json`,
      JSON.stringify({
        slug: board.slug,
        node: board.node,
        ratio: diff.ratio,
        exact: diff.exact,
      })
    );

    expect(diff.ratio).toBeLessThanOrEqual(MAX_DIFF);
  });
}
