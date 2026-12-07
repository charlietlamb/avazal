import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { BOARDS } from "../ledger/boards";
import { startReference } from "../ledger/reference/server";
import { openBoard, openLedger } from "../ledger/support/ledger-page";
import {
  pixelDiff,
  type Region,
  sideBySide,
} from "../ledger/support/pixel-diff";

const MAX_DIFF = 0.08;
test.setTimeout(180_000);

const ALLOWANCES: Readonly<
  Record<string, { readonly region: Region; readonly reason: string }>
> = {
  "02a-chains": {
    region: { x: 1268, y: 388, width: 60, height: 28 },
    reason:
      "Paper draws the Shipped row's three avatars side by side while every other row overlaps them by 3px; the app overlaps them consistently",
  },
};

const resultsDir = new URL("../ledger/.parity/", import.meta.url).pathname;
const only = process.env.BOARD;

let reference: Awaited<ReturnType<typeof startReference>>;

test.skip(
  Boolean(process.env.VITE_LEDGER_API_URL),
  "reads the in-browser Ledger mock"
);
test.use({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  timezoneId: "UTC",
  locale: "en-GB",
  colorScheme: "dark",
  launchOptions: { args: ["--font-render-hinting=none", "--disable-lcd-text"] },
});

test.beforeAll(async () => {
  reference = await startReference();
});

test.afterAll(() => reference.close());

for (const board of BOARDS) {
  const paperFile = new URL(
    `../ledger/paper/${board.slug}.tsx`,
    import.meta.url
  );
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

    await openBoard(page, reference.origin, board.slug);
    const paper = await page.screenshot();

    await openLedger(page, board.path, board.fixture);
    await board.prepare?.(page);
    const actual = await page.screenshot({ animations: "disabled" });

    const diff = pixelDiff(paper, actual, allowance?.region);
    const dir = `${resultsDir}${board.slug}/`;
    mkdirSync(dir, { recursive: true });
    writeFileSync(`${dir}paper.png`, paper);
    writeFileSync(`${dir}app.png`, actual);
    writeFileSync(`${dir}diff.png`, diff.image);
    writeFileSync(`${dir}side-by-side.png`, sideBySide(paper, actual));
    writeFileSync(
      `${dir}result.json`,
      JSON.stringify({
        slug: board.slug,
        node: board.node,
        ratio: diff.ratio,
        exact: diff.exact,
      })
    );

    test.info().annotations.push({
      type: "diff ratio",
      description: diff.ratio.toFixed(5),
    });
    expect(diff.ratio).toBeLessThanOrEqual(MAX_DIFF);
  });
}
