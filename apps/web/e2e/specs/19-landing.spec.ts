import { expect, type Page, test } from "@playwright/test";
import {
  layoutScore,
  recordShifts,
  settle,
  shiftReport,
  takeShifts,
} from "../layout-shift";
import { FULL_MOTION } from "../motion";

interface Frame {
  readonly heading: string;
  readonly lit: number;
}

interface ProbeWindow {
  __frames?: Frame[];
  __litShare?: (canvas: Element | null) => number;
}

const CANVAS = '[data-design="glow-dither"] canvas';
const MIN_LIT = 0.5;

const litShare = (canvas: Element | null) => {
  const data =
    canvas instanceof HTMLCanvasElement
      ? (canvas
          .getContext("2d")
          ?.getImageData(0, 0, canvas.width, canvas.height).data ?? [])
      : [];
  let lit = 0;
  for (let i = 0; i < data.length; i += 4) {
    lit += (data[i] ?? 0) + (data[i + 1] ?? 0) + (data[i + 2] ?? 0) > 0 ? 1 : 0;
  }
  return data.length === 0 ? 0 : lit / (data.length / 4);
};

const recordFrames = (page: Page) =>
  page.addInitScript((selector) => {
    const store = window as ProbeWindow;
    store.__frames = [];
    const sample = () => {
      const heading = document.querySelector("h1");
      if (heading) {
        const box = heading.getBoundingClientRect();
        store.__frames?.push({
          heading: `${box.x},${box.y} ${box.width}x${box.height}`,
          lit: store.__litShare?.(document.querySelector(selector)) ?? 0,
        });
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  }, CANVAS);

const takeFrames = (page: Page): Promise<Frame[]> =>
  page.evaluate(() => (window as ProbeWindow).__frames?.splice(0) ?? []);

const canvasLit = (page: Page) =>
  page.evaluate(
    (selector) =>
      (window as ProbeWindow).__litShare?.(document.querySelector(selector)) ??
      0,
    CANVAS
  );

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
  ...FULL_MOTION,
});

test.beforeEach(({ page }) =>
  page.addInitScript({ content: `window.__litShare = ${litShare}` })
);

test.describe("landing page", () => {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`paints the dither in ${colorScheme} before any script bundle loads`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await page.route("**/*.js", (route) => route.abort());
      await page.goto("/home");
      expect(await canvasLit(page)).toBeGreaterThan(MIN_LIT);
    });

    test(`shows the dither in ${colorScheme} from the first frame without shifting`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await recordShifts(page);
      await recordFrames(page);
      await page.goto("/home");
      await expect.poll(() => canvasLit(page)).toBeGreaterThan(MIN_LIT);
      await expectStillFirstLoad(page);

      const frames = await takeFrames(page);
      expect(frames.length).toBeGreaterThan(0);
      expect(new Set(frames.map((frame) => frame.heading)).size).toBe(1);
      expect(frames.filter((frame) => frame.lit <= MIN_LIT)).toEqual([]);
    });
  }

  test("keeps a still dither with reduced motion and does not shift", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await recordShifts(page);
    await page.goto("/home");
    await expect.poll(() => canvasLit(page)).toBeGreaterThan(MIN_LIT);
    await expectStillFirstLoad(page);
    expect(await canvasLit(page)).toBeGreaterThan(MIN_LIT);
  });
});
