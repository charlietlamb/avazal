import { expect, type Locator, type Page } from "@playwright/test";

interface ShiftEntry extends PerformanceEntry {
  readonly hadRecentInput: boolean;
  readonly sources: readonly {
    readonly currentRect: DOMRectReadOnly;
    readonly node?: Node;
    readonly previousRect: DOMRectReadOnly;
  }[];
  readonly value: number;
}

interface TraceWindow {
  __scrollTrace?: number[];
  __streamShiftObserver?: PerformanceObserver;
  __streamShifts?: string[];
}

const AT_BOTTOM_PX = 2;
const SETTLE_MS = 800;
const CONFIRM_MS = 30_000;
const MEASURE_MS = 300;

export const channelScroller = (page: Page) =>
  page.locator("section .overflow-y-auto").first();

export const distanceFromBottom = (scroller: Locator) =>
  scroller.evaluate(
    (element) => element.scrollHeight - element.scrollTop - element.clientHeight
  );

export const scrollTopOf = (scroller: Locator) =>
  scroller.evaluate((element) => element.scrollTop);

const twoFrames = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      )
  );

export const settled = (scroller: Locator) =>
  expect(scroller.locator("[data-outbox]")).toHaveCount(0, {
    timeout: CONFIRM_MS,
  });

const scrollGap = (scroller: Locator, px: number) =>
  scroller.evaluate((element, gap) => {
    element.scrollTop = element.scrollHeight - element.clientHeight - gap;
  }, px);

export const scrollAboveBottom = async (scroller: Locator, px: number) => {
  await settled(scroller);
  await expect(async () => {
    await scrollGap(scroller, px);
    await twoFrames(scroller.page());
    await scroller.page().waitForTimeout(MEASURE_MS);
    expect(
      Math.abs((await distanceFromBottom(scroller)) - px)
    ).toBeLessThanOrEqual(AT_BOTTOM_PX);
  }).toPass();
};

export const scrollToTop = async (scroller: Locator) => {
  await settled(scroller);
  await scroller.evaluate((element) => {
    element.scrollTop = 0;
  });
  await twoFrames(scroller.page());
};

export const scrollToEnd = async (scroller: Locator) => {
  await scroller.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await twoFrames(scroller.page());
};

export const traceScroll = (scroller: Locator) =>
  scroller.evaluate((element) => {
    const store = window as TraceWindow;
    const trace: number[] = [];
    store.__scrollTrace = trace;
    const shifts: string[] = [];
    store.__streamShifts = shifts;
    store.__streamShiftObserver?.disconnect();
    store.__streamShiftObserver = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as ShiftEntry[]) {
        const inside = entry.sources.filter(
          (source) => source.node !== undefined && element.contains(source.node)
        );
        if (!entry.hadRecentInput && inside.length > 0) {
          shifts.push(
            inside
              .map(
                (source) =>
                  `${(source.node?.textContent ?? "").slice(0, 40)} ${Math.round(source.previousRect.y)} -> ${Math.round(source.currentRect.y)}`
              )
              .join(" | ")
          );
        }
      }
    });
    store.__streamShiftObserver.observe({ type: "layout-shift" });
    const reference = [...element.querySelectorAll("[data-index]")].at(-1);
    const sample = () => {
      if (store.__scrollTrace !== trace || !reference?.isConnected) {
        return;
      }
      trace.push(
        reference.getBoundingClientRect().top -
          element.getBoundingClientRect().top
      );
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });

const readTrace = (page: Page) =>
  page.evaluate(() => {
    const store = window as TraceWindow;
    const trace = store.__scrollTrace ?? [];
    store.__scrollTrace = undefined;
    return trace;
  });

const readStreamShifts = (page: Page) =>
  page.evaluate(() => (window as TraceWindow).__streamShifts ?? []);

const downwardSteps = (trace: readonly number[]) =>
  trace.flatMap((top, index) => {
    const previous = trace[index - 1];
    return previous !== undefined && top > previous + 1
      ? [`${previous} -> ${top}`]
      : [];
  });

export const expectLandedAtBottom = async ({
  composer,
  row,
  scroller,
}: {
  readonly composer: Locator;
  readonly row: Locator;
  readonly scroller: Locator;
}) => {
  await expect(row).toBeInViewport();
  await settled(scroller);
  await expect
    .poll(() => distanceFromBottom(scroller))
    .toBeLessThanOrEqual(AT_BOTTOM_PX);
  await scroller.page().waitForTimeout(SETTLE_MS);
  expect(await distanceFromBottom(scroller)).toBeLessThanOrEqual(AT_BOTTOM_PX);
  const rowBox = await row.boundingBox();
  const composerBox = await composer.boundingBox();
  expect(rowBox, "sent row box").not.toBeNull();
  expect(composerBox, "composer box").not.toBeNull();
  expect(
    (rowBox?.y ?? 0) + (rowBox?.height ?? 0),
    "the sent message sits above the composer"
  ).toBeLessThanOrEqual((composerBox?.y ?? 0) + 1);
  expect(
    downwardSteps(await readTrace(scroller.page())),
    "rows on screen only move up, never back down"
  ).toEqual([]);
  expect(
    await readStreamShifts(scroller.page()),
    "nothing in the stream shifts without input"
  ).toEqual([]);
};
