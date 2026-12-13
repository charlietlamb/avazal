import { expect, type Locator, type Page } from "@playwright/test";
import { BUSY } from "./loaded";

interface ShiftSource {
  readonly current: string;
  readonly inChatSidebar: boolean;
  readonly inSidebarTime: boolean;
  readonly inTabBar: boolean;
  readonly node: string;
  readonly previous: string;
}

export interface Shift {
  readonly hadRecentInput: boolean;
  readonly sources: readonly ShiftSource[];
  readonly time: number;
  readonly value: number;
}

interface ShiftWindow {
  __shifts?: Shift[];
}

const SETTLE_QUIET_MS = 400;
const SETTLE_LIMIT_MS = 8000;

export const recordShifts = (page: Page) =>
  page.addInitScript(() => {
    const store = window as unknown as ShiftWindow;
    store.__shifts = [];
    const rect = (value: DOMRectReadOnly) =>
      `${Math.round(value.x)},${Math.round(value.y)} ${Math.round(value.width)}x${Math.round(value.height)}`;
    const describe = (node: Node | null | undefined) => {
      if (!(node instanceof Element)) {
        return node?.nodeName ?? "?";
      }
      const tag = node.tagName.toLowerCase();
      const data = [...node.attributes]
        .filter((attribute) => attribute.name.startsWith("data-"))
        .map((attribute) => `[${attribute.name}]`)
        .join("");
      const text = (node.textContent ?? "").trim().slice(0, 40);
      return `${tag}${data} "${text}"`;
    };
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as unknown as {
        hadRecentInput: boolean;
        sources: {
          currentRect: DOMRectReadOnly;
          node?: Node;
          previousRect: DOMRectReadOnly;
        }[];
        startTime: number;
        value: number;
      }[]) {
        store.__shifts?.push({
          value: entry.value,
          hadRecentInput: entry.hadRecentInput,
          time: entry.startTime,
          sources: entry.sources.map((source) => ({
            node: describe(source.node),
            inChatSidebar:
              (source.node instanceof Element
                ? source.node
                : source.node?.parentElement
              )?.closest("[data-design=chat-sidebar]") != null,
            inSidebarTime:
              (source.node instanceof Element
                ? source.node
                : source.node?.parentElement
              )?.closest("[data-slot=sidebar-time]") != null,
            inTabBar:
              source.node instanceof Element &&
              source.node.closest("[data-design=tab-bar]") !== null,
            previous: rect(source.previousRect),
            current: rect(source.currentRect),
          })),
        });
      }
    }).observe({ type: "layout-shift", buffered: true });
    const skeletons = window as { __skeletons?: number };
    skeletons.__skeletons = 0;
    new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (
            node instanceof Element &&
            (node.matches("[data-skeleton]") ||
              node.querySelector("[data-skeleton]") !== null)
          ) {
            skeletons.__skeletons = (skeletons.__skeletons ?? 0) + 1;
          }
        }
      }
    }).observe(document, { childList: true, subtree: true });
  });

export const takeSkeletons = (page: Page): Promise<number> =>
  page.evaluate(() => {
    const store = window as { __skeletons?: number };
    const count = store.__skeletons ?? 0;
    store.__skeletons = 0;
    return count;
  });

export const takeShifts = (page: Page): Promise<Shift[]> =>
  page.evaluate(
    () => (window as unknown as ShiftWindow).__shifts?.splice(0) ?? []
  );

export const layoutScore = (shifts: readonly Shift[]) =>
  shifts
    .filter((shift) => !shift.hadRecentInput)
    .reduce((total, shift) => total + shift.value, 0);

const busy = (page: Page) =>
  page.evaluate((selector) => document.querySelector(selector) !== null, BUSY);

export const settle = async (page: Page) => {
  const start = Date.now();
  let quietSince = Date.now();
  let seen = 0;
  while (Date.now() - start < SETTLE_LIMIT_MS) {
    const count = await page.evaluate(
      () => (window as unknown as ShiftWindow).__shifts?.length ?? 0
    );
    if (count !== seen || (await busy(page))) {
      seen = count;
      quietSince = Date.now();
    }
    if (Date.now() - quietSince >= SETTLE_QUIET_MS) {
      return;
    }
    await page.waitForTimeout(50);
  }
};

export const shiftReport = (shifts: readonly Shift[]) =>
  shifts
    .filter((shift) => !shift.hadRecentInput)
    .map(
      (shift) =>
        `${shift.value.toFixed(4)} @${Math.round(shift.time)}ms ${shift.sources
          .map(
            (source) => `${source.node} ${source.previous} -> ${source.current}`
          )
          .join(" | ")}`
    )
    .join("\n");

export const outsideTabBar = (shift: Shift) =>
  shift.sources.some((source) => !source.inTabBar);

export const expectNoShift = async (
  page: Page,
  label: string,
  action: () => Promise<unknown>,
  { opensTab = false }: { readonly opensTab?: boolean } = {}
) => {
  await settle(page);
  await takeShifts(page);
  await action();
  await settle(page);
  const recorded = await takeShifts(page);
  const shifts = opensTab ? recorded.filter(outsideTabBar) : recorded;
  expect(
    layoutScore(shifts),
    `${label} shifted layout:\n${shiftReport(shifts)}`
  ).toBe(0);
};

export const syntheticClick = (target: Locator) =>
  target.evaluate((element: HTMLElement) => {
    (window as { __timeStart?: number }).__timeStart = performance.now();
    element.click();
  });

export const syntheticKey = (page: Page, key: string) =>
  page.evaluate((pressed) => {
    (window as { __timeStart?: number }).__timeStart = performance.now();
    window.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: pressed,
        bubbles: true,
        cancelable: true,
      })
    );
  }, key);
