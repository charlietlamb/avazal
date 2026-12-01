import type { Page } from "@playwright/test";

export interface Scroll {
  readonly maxFrameMs: number;
  readonly slowFrames: number;
  readonly topMs: number;
}

const SCROLL_STEP_PX = 400;
export const SLOW_FRAME_MS = 34;
const SCROLL_LIMIT_MS = 30_000;

export const scrollThreadToTop = (page: Page, first: string) =>
  page.evaluate(
    ({ step, slow, wanted, limit }) =>
      new Promise<Scroll>((resolve) => {
        const pane = document.querySelector("[aria-label=Thread]");
        const scroller = [...(pane?.querySelectorAll("*") ?? [])].find(
          (node) =>
            node.scrollHeight > node.clientHeight + 1 &&
            getComputedStyle(node).overflowY !== "visible"
        );
        const start = performance.now();
        const gaps: number[] = [];
        let last = start;
        const firstRow = new RegExp(`${wanted}(?!\\d)`, "u");
        const painted = () =>
          [...(pane?.querySelectorAll("[data-index]") ?? [])].some((row) =>
            firstRow.test(row.textContent ?? "")
          );
        const tick = (now: number) => {
          gaps.push(now - last);
          last = now;
          if (
            scroller === undefined ||
            (scroller.scrollTop === 0 && painted()) ||
            now - start > limit
          ) {
            resolve({
              topMs: now - start,
              maxFrameMs: Math.max(...gaps),
              slowFrames: gaps.filter((gap) => gap > slow).length,
            });
            return;
          }
          scroller.scrollTop = Math.max(0, scroller.scrollTop - step);
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
    {
      step: SCROLL_STEP_PX,
      slow: SLOW_FRAME_MS,
      wanted: first,
      limit: SCROLL_LIMIT_MS,
    }
  );
