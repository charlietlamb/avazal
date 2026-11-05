import { expect, type Page, test } from "@playwright/test";
import { composer, message, sidebarLink } from "../../../web/e2e/chat";
import {
  channelScroller,
  expectLandedAtBottom,
  scrollAboveBottom,
  scrollToTop,
  traceScroll,
} from "../../../web/e2e/stream-scroll";
import { type Desktop, launchDesktop, signInDesktop } from "../desktop";

const CHANNEL_BOX = "Message #general";
const STAMP = Date.now();
const OVERFLOW_PX = 600;
const FILLER_LIMIT = 30;
const OPEN_ATTEMPT_MS = 5000;
const OPEN_TIMEOUT_MS = 60_000;
const LAUNCH_SETTLE_MS = 1000;

let desktop: Desktop;

const send = async (window: Page, text: string) => {
  const box = composer(window, CHANNEL_BOX);
  await box.click();
  await window.keyboard.insertText(text);
  await box.press("Enter");
  await expect(message(window, text)).toBeVisible();
};

const overflows = (window: Page) =>
  channelScroller(window).evaluate(
    (element, px) => element.scrollHeight - element.clientHeight > px,
    OVERFLOW_PX
  );

const fillGeneral = async (window: Page) => {
  for (let index = 0; index < FILLER_LIMIT; index++) {
    if (await overflows(window)) {
      return;
    }
    await send(window, `Desktop scroll filler ${index} ${STAMP}`);
  }
};

const frame = (window: Page) =>
  window
    .locator("[data-composer]")
    .filter({ has: composer(window, CHANNEL_BOX) });

test.beforeEach(async ({ browser }) => {
  desktop = await launchDesktop();
  await signInDesktop(desktop, browser);
  await desktop.window.goto("app://avazal/chat");
  await expect(async () => {
    await sidebarLink(desktop.window, "general").click();
    await expect(composer(desktop.window, CHANNEL_BOX)).toBeVisible({
      timeout: OPEN_ATTEMPT_MS,
    });
    await desktop.window.waitForTimeout(LAUNCH_SETTLE_MS);
    await expect(composer(desktop.window, CHANNEL_BOX)).toBeVisible({
      timeout: OPEN_ATTEMPT_MS,
    });
  }).toPass({ timeout: OPEN_TIMEOUT_MS });
  await fillGeneral(desktop.window);
});

test.afterEach(async () => {
  await desktop.app.close();
});

test("a message sent from just above the bottom lands above the composer", async () => {
  const { window } = desktop;
  const scroller = channelScroller(window);
  await scrollAboveBottom(scroller, 120);
  await traceScroll(scroller);
  const text = `Desktop near bottom ${STAMP}`;
  await send(window, text);
  await expectLandedAtBottom({
    composer: frame(window),
    row: message(window, text),
    scroller,
  });
});

test("a message sent from the top of history jumps to the latest", async () => {
  const { window } = desktop;
  const scroller = channelScroller(window);
  await scrollToTop(scroller);
  await traceScroll(scroller);
  const text = `Desktop far up ${STAMP}`;
  await send(window, text);
  await expectLandedAtBottom({
    composer: frame(window),
    row: message(window, text),
    scroller,
  });
});
