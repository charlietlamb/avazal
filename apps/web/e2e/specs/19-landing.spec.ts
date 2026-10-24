import { expect, type Page, test } from "@playwright/test";
import {
  layoutScore,
  recordShifts,
  settle,
  shiftReport,
  takeShifts,
} from "../layout-shift";

interface Frame {
  readonly canvas: boolean;
  readonly heading: string;
  readonly opacity: number;
  readonly time: number;
}

interface FrameWindow {
  __frames?: Frame[];
}

const FADE_SETTLE_MS = 4000;
const HIDDEN = 0.01;
const MIN_FADE_MS = 500;
const MAX_FIRST_VISIBLE_SHARE = 0.5;
const DITHER = "main > [aria-hidden]";

const recordFrames = (page: Page) =>
  page.addInitScript(() => {
    const store = window as FrameWindow;
    store.__frames = [];
    const start = performance.now();
    const sample = () => {
      const dither = document.querySelector("main > [aria-hidden]");
      const heading = document.querySelector("h1");
      if (dither && heading) {
        const box = heading.getBoundingClientRect();
        store.__frames?.push({
          time: performance.now() - start,
          opacity: Number(getComputedStyle(dither).opacity),
          canvas: (dither.querySelector("canvas")?.width ?? 0) > 0,
          heading: `${box.x},${box.y} ${box.width}x${box.height}`,
        });
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });

const takeFrames = (page: Page): Promise<Frame[]> =>
  page.evaluate(() => (window as FrameWindow).__frames?.splice(0) ?? []);

const expectStillFirstLoad = async (page: Page) => {
  await settle(page);
  const shifts = await takeShifts(page);
  expect(
    layoutScore(shifts),
    `landing shifted on first load:\n${shiftReport(shifts)}`
  ).toBe(0);
};

test.use({
  storageState: { cookies: [], origins: [] },
  reducedMotion: "no-preference",
  contextOptions: { reducedMotion: "no-preference" },
  launchOptions: {
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  },
});

test.describe("landing page", () => {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`loads in ${colorScheme} without shifting and fades the dither in once it has drawn`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await recordShifts(page);
      await recordFrames(page);
      await page.goto("/home");
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(FADE_SETTLE_MS);
      await expectStillFirstLoad(page);

      const frames = await takeFrames(page);
      expect(frames.length).toBeGreaterThan(0);
      expect(new Set(frames.map((frame) => frame.heading)).size).toBe(1);
      expect(
        await page.evaluate(() =>
          document.fonts.check('500 72px "Inter Variable"')
        )
      ).toBe(true);

      expect(frames[0]?.opacity).toBeLessThan(HIDDEN);
      expect(
        frames.filter((frame) => frame.opacity >= HIDDEN && !frame.canvas)
      ).toEqual([]);

      const target = frames.at(-1)?.opacity ?? 0;
      expect(target).toBeGreaterThan(HIDDEN);
      const steps = frames
        .slice(1)
        .map((frame, index) => frame.opacity - (frames[index]?.opacity ?? 0));
      expect(steps.every((step) => step >= -0.001)).toBe(true);

      const visible = frames.filter((frame) => frame.opacity >= HIDDEN);
      const settled = frames.find((frame) => frame.opacity >= target - 0.001);
      expect(settled).toBeDefined();
      expect(visible[0]?.opacity ?? 0).toBeLessThanOrEqual(
        target * MAX_FIRST_VISIBLE_SHARE
      );
      expect(
        (settled?.time ?? 0) - (visible[0]?.time ?? 0)
      ).toBeGreaterThanOrEqual(MIN_FADE_MS);
    });
  }

  test("skips the dither with reduced motion and still does not shift", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await recordShifts(page);
    await page.goto("/home");
    await page.waitForLoadState("networkidle");
    await expectStillFirstLoad(page);
    await expect(page.locator(`${DITHER} canvas`)).toHaveCount(0);
  });
});
