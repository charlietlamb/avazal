import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { BOARDS } from "../boards";
import { openBoard, openLedger } from "../support/ledger-page";
import { pixelDiff, sideBySide } from "../support/pixel-diff";

const MAX_DIFF = Number(process.env.PARITY_MAX_DIFF ?? 0.005);
const resultsDir = new URL("../.parity/", import.meta.url).pathname;
const only = process.env.BOARD;

for (const board of BOARDS) {
  const paperFile = new URL(`../paper/${board.slug}.tsx`, import.meta.url);

  test(`${board.name} matches Paper`, async ({ page }) => {
    test.skip(!existsSync(paperFile), "board not exported yet");
    test.skip(Boolean(only) && only !== board.slug, "filtered");

    await openBoard(page, board.slug);
    const reference = await page.screenshot();

    await openLedger(page, board.path, board.fixture);
    await board.prepare?.(page);
    const actual = await page.screenshot({ animations: "disabled" });

    const diff = pixelDiff(reference, actual);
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
