import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, type Locator, test } from "@playwright/test";
import {
  CHAT_STATE,
  message,
  openChat,
  prepareChat,
  sidebarLink,
} from "../chat";

const SEED_SCRIPT = fileURLToPath(
  new URL("../../../server/scripts/seed-chat.ts", import.meta.url)
);
const ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const NEWEST = "Scroll message 1199 about the Harbor export";
const FIRST_PAGE_OLDEST = 1150;
const STEPS = 300;
const STEP_PX = 60;
const STEP_MS = 16;
const OLDER_LATENCY_MS = 800;
const JUMP_PX = 3;
const SCROLL_INDEX = /Scroll message (\d+)/;
const LOADING_TEXT = /Loading earlier messages/;
const OLDER_PAGE_REQUEST = /\/messages\?.*before=/;

interface Frame {
  readonly loading: boolean;
  readonly move: number | null;
  readonly scroll: number;
  readonly wheel: number;
}

interface FrameWindow {
  __scrollFrames?: Frame[];
}

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
  execFileSync("bun", ["run", SEED_SCRIPT, "scroll"], {
    cwd: ROOT,
    env: process.env,
    stdio: "pipe",
  });
});

const recordFrames = (stream: Locator) =>
  stream.evaluate((scroller: HTMLElement, loadingText: string) => {
    const store = window as FrameWindow;
    const frames: Frame[] = [];
    store.__scrollFrames = frames;
    let wheel = 0;
    scroller.addEventListener(
      "wheel",
      (event) => {
        wheel += event.deltaY;
      },
      { passive: true }
    );
    let tracked: Element | null = null;
    let lastTop = 0;
    const middleRow = () => {
      const box = scroller.getBoundingClientRect();
      const middle = box.top + box.height / 2;
      return (
        [...scroller.querySelectorAll("article")].find((article) => {
          const rect = article.getBoundingClientRect();
          return rect.top <= middle && rect.bottom >= middle;
        }) ?? null
      );
    };
    const painted = new MessageChannel();
    const afterPaint = () => painted.port2.postMessage(0);
    painted.port1.onmessage = () => {
      const move = tracked?.isConnected
        ? tracked.getBoundingClientRect().top - lastTop
        : null;
      tracked = middleRow();
      lastTop = tracked?.getBoundingClientRect().top ?? 0;
      frames.push({
        loading: new RegExp(loadingText).test(scroller.textContent ?? ""),
        move,
        scroll: scroller.scrollTop,
        wheel,
      });
      wheel = 0;
      if (store.__scrollFrames === frames) {
        requestAnimationFrame(afterPaint);
      }
    };
    requestAnimationFrame(afterPaint);
  }, LOADING_TEXT.source);

const takeFrames = (stream: Locator) =>
  stream.evaluate(() => {
    const store = window as FrameWindow;
    const frames = store.__scrollFrames ?? [];
    store.__scrollFrames = undefined;
    return frames;
  });

const near = (value: number, target: number) =>
  Math.abs(value - target) <= JUMP_PX;

/* Wheel input and the scroll it causes can land a frame apart; that pair is the probe's timing, not a jump the reader sees. */
const lateScroll = (frames: readonly Frame[], index: number) => {
  const frame = frames[index];
  const next = frames[index + 1];
  const previous = frames[index - 1];
  const late = (first?: Frame, second?: Frame) =>
    first !== undefined &&
    second !== undefined &&
    near(first.move ?? 0, 0) &&
    near(second.wheel, 0) &&
    near(second.move ?? 0, -first.wheel);
  return late(frame, next) || late(previous, frame);
};

const jumps = (frames: readonly Frame[]) =>
  frames.flatMap((frame, index) => {
    if (frame.move === null || frame.scroll <= 0) {
      return [];
    }
    const jump = frame.move + frame.wheel;
    return near(jump, 0) || lateScroll(frames, index) ? [] : [Math.round(jump)];
  });

test("scrolling up through history keeps every row steady and older pages arrive unseen", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await page.route(OLDER_PAGE_REQUEST, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, OLDER_LATENCY_MS));
    await route.continue();
  });
  await openChat(page);
  await sidebarLink(page, "scroll-history").click();
  await expect(message(page, NEWEST)).toBeInViewport();
  const stream = page.locator("section .overflow-y-auto").first();
  await stream.hover();
  await recordFrames(stream);
  for (let step = 0; step < STEPS; step += 1) {
    await page.mouse.wheel(0, -STEP_PX);
    await page.waitForTimeout(STEP_MS);
  }
  await page.waitForTimeout(500);
  const frames = await takeFrames(stream);
  const seen = jumps(frames);
  const oldest = await stream
    .getByRole("article")
    .evaluateAll(
      (articles, pattern) =>
        Math.min(
          ...articles.map((article) =>
            Number(
              new RegExp(pattern).exec(article.textContent ?? "")?.[1] ??
                Number.POSITIVE_INFINITY
            )
          )
        ),
      SCROLL_INDEX.source
    );
  info.annotations.push({
    type: "scrollback",
    description: `${frames.length} frames, ${seen.length} jumps (${seen.slice(0, 10).join(", ")}), oldest #${oldest}`,
  });
  expect(seen, "rows jumping while scrolling up").toEqual([]);
  expect(
    frames.filter((frame) => frame.loading).length,
    "frames showing a loading line"
  ).toBe(0);
  expect(
    frames.filter((frame) => frame.scroll <= 0 && frame.wheel !== 0).length,
    "frames stuck at the top waiting for history"
  ).toBe(0);
  expect(oldest, "older pages loaded").toBeLessThan(FIRST_PAGE_OLDEST);
});

/* Headless Chromium ignores thumb drags, so the test presses in the scrollbar gutter and moves the scroll position itself, the way a held thumb does. */
const holdThumbAt = (stream: Locator, top: number) =>
  stream.evaluate((scroller: HTMLElement, target: number) => {
    Object.getOwnPropertyDescriptor(Element.prototype, "scrollTop")?.set?.call(
      scroller,
      target
    );
  }, top);

const countAppScrollWrites = (stream: Locator) =>
  stream.evaluate((scroller: HTMLElement) => {
    const store = window as { __scrollWrites?: number };
    store.__scrollWrites = 0;
    const top = Object.getOwnPropertyDescriptor(Element.prototype, "scrollTop");
    Object.defineProperty(scroller, "scrollTop", {
      configurable: true,
      get: () => top?.get?.call(scroller),
      set: (value: number) => {
        store.__scrollWrites = (store.__scrollWrites ?? 0) + 1;
        top?.set?.call(scroller, value);
      },
    });
    const scrollTo = scroller.scrollTo.bind(scroller);
    scroller.scrollTo = ((options: ScrollToOptions) => {
      store.__scrollWrites = (store.__scrollWrites ?? 0) + 1;
      scrollTo(options);
    }) as typeof scroller.scrollTo;
  });

const appScrollWrites = (stream: Locator) =>
  stream.evaluate(
    () => (window as { __scrollWrites?: number }).__scrollWrites ?? 0
  );

test("a held scrollbar thumb is never scrolled by the stream, and older pages load above the reader on release", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openChat(page);
  await sidebarLink(page, "scroll-history").click();
  await expect(message(page, NEWEST)).toBeInViewport();
  const stream = page.locator("section .overflow-y-auto").first();
  const box = await stream.boundingBox();
  if (box === null) {
    throw new Error("message stream is not visible");
  }
  const from = await stream.evaluate((scroller) => scroller.scrollTop);
  const gutter = await stream.evaluate(
    (scroller: HTMLElement) => scroller.offsetWidth - scroller.clientWidth
  );
  await countAppScrollWrites(stream);
  await page.mouse.move(box.x + box.width - gutter / 2, box.y + box.height / 2);
  await page.mouse.down();
  for (let step = 1; step <= 30; step += 1) {
    await holdThumbAt(stream, Math.round(from * (1 - step / 30)));
    await page.waitForTimeout(STEP_MS);
  }
  await page.waitForTimeout(1000);
  expect(
    await appScrollWrites(stream),
    "scroll writes fighting the thumb"
  ).toBe(0);
  const top = await stream.evaluate((scroller: HTMLElement, pattern) => {
    const edge = scroller.getBoundingClientRect().top;
    const row = [...scroller.querySelectorAll("article")].find(
      (article) =>
        article.getBoundingClientRect().top >= edge &&
        new RegExp(pattern).test(article.textContent ?? "")
    );
    return new RegExp(pattern).exec(row?.textContent ?? "")?.[1] ?? null;
  }, SCROLL_INDEX.source);
  expect(top, "rows painted under the held thumb").not.toBeNull();
  const reading = message(page, `Scroll message ${top} about`);
  await expect(reading).toBeInViewport();
  await page.mouse.up();
  await expect
    .poll(() => stream.evaluate((scroller) => scroller.scrollTop))
    .toBeGreaterThan(0);
  await expect(reading).toBeInViewport();
});
