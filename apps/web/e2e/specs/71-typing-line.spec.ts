import { expect, type Locator, test } from "@playwright/test";
import { FULL_MOTION, REDUCED_MOTION } from "../motion";
import {
  distanceFromBottom,
  scrollAboveBottom,
  scrollToEnd,
} from "../stream-scroll";

const FIXTURE = "/dev/chat?state=design";
const GENERAL = "conversation=chcv_c0general";
const DESIGN = "conversation=chcv_c0design";
const THREAD = "thread=%221792399200.000000%22";
const STEP_MS = 15_000;
const LINE_PX = 20;
const IDLE = /^$/;
const ONE = /^\w+ is typing$/;
const TWO = /^\w+ and \w+ are typing$/;
const MANY = /^\w+, \w+ and 2 others are typing$/;
const TRANSPARENT = "rgba(0, 0, 0, 0)";

const layout = (footer: Locator) =>
  footer.evaluate((element) => {
    const view = element.previousElementSibling;
    const box = (node: Element | null | undefined) =>
      node?.getBoundingClientRect().toJSON();
    return {
      composer: box(element.querySelector("[data-composer-card]")),
      lastMessage: box(
        [...(view?.querySelectorAll("[data-message]") ?? [])].at(-1)
      ),
      line: box(element.querySelector("[data-typing-line]")),
      scrollHeight: view?.scrollHeight,
      scrollTop: view?.scrollTop,
      send: box(
        element.querySelector('[data-composer-card] [data-design="send"]')
      ),
      view: box(view),
    };
  });

for (const { surface, width, height, scrolled } of [
  { surface: "channel", width: 1280, height: 800, scrolled: false },
  { surface: "channel", width: 360, height: 800, scrolled: false },
  { surface: "channel", width: 1280, height: 440, scrolled: true },
  { surface: "thread", width: 1280, height: 800, scrolled: false },
  { surface: "thread", width: 1280, height: 395, scrolled: true },
]) {
  test.describe(`${surface} typing at ${width}px, ${scrolled ? "reading history" : "at newest"}`, () => {
    test.use({
      ...FULL_MOTION,
      viewport: { width, height },
    });

    test("floats over the viewport without moving scroll or the composer", async ({
      page,
    }) => {
      const thread = surface === "thread";
      const channel = thread || scrolled ? DESIGN : GENERAL;
      await page.goto(
        `${FIXTURE}&scene=typing-cycle&${channel}${thread ? `&${THREAD}` : ""}`
      );
      const pane = thread
        ? page.getByRole("complementary", { name: "Thread" })
        : page;
      const footer = pane.locator("[data-stream-footer]");
      const line = footer.locator("[data-composer] > [data-typing-line]");
      const status = line.locator('[aria-live="polite"]');
      const label = line.locator(":scope > div");
      const scroller = pane.locator("div:has(+ [data-stream-footer])");
      await expect(scroller).toHaveCSS("overflow-y", "auto");
      await expect(scroller).toHaveCSS("mask-image", "none");
      await expect(line).toHaveCSS("position", "absolute");
      await expect(line).toHaveCSS("pointer-events", "none");
      await page.evaluate(() => document.fonts.ready);

      if (scrolled) {
        await scrollAboveBottom(scroller, 70);
      } else {
        await scrollToEnd(scroller);
        await expect
          .poll(() => distanceFromBottom(scroller))
          .toBeLessThanOrEqual(1);
      }

      await expect(status).toHaveText(IDLE, { timeout: STEP_MS });
      const idle = await layout(footer);
      expect(idle.composer).toBeDefined();
      expect(idle.send).toBeDefined();
      expect(idle.lastMessage).toBeDefined();
      expect(idle.line.height).toBe(LINE_PX);
      expect(idle.view.bottom).toBe(idle.composer.top);
      expect(idle.line.bottom).toBe(idle.composer.top);
      expect([idle.line.left, idle.line.width]).toEqual([
        idle.composer.left,
        idle.composer.width,
      ]);
      if (!scrolled) {
        expect(idle.lastMessage.top).toBeGreaterThanOrEqual(idle.view.top);
        expect(idle.lastMessage.bottom).toBeLessThanOrEqual(idle.line.top);
      }

      const fades = await label.evaluateHandle((node) => {
        const transitions: { fadeOut: boolean; text: string | null }[] = [];
        node.addEventListener("transitionstart", (event) => {
          if (
            event instanceof TransitionEvent &&
            event.propertyName === "opacity"
          ) {
            transitions.push({
              fadeOut: node.classList.contains("opacity-0"),
              text: node.querySelector(".truncate")?.textContent ?? null,
            });
          }
        });
        return transitions;
      });

      for (const text of [ONE, TWO, MANY, IDLE]) {
        await expect(status).toHaveText(text, { timeout: STEP_MS });
        expect(await layout(footer)).toEqual(idle);
        if (text === ONE) {
          await expect(label).toHaveCSS("opacity", "1");
          for (const layer of [
            label,
            line,
            footer.locator("[data-composer]"),
            footer.locator(":scope > div"),
            footer,
          ]) {
            await expect(layer).toHaveCSS("background-color", TRANSPARENT);
            await expect(layer).toHaveCSS("background-image", "none");
            await expect(layer).toHaveCSS("mask-image", "none");
            await expect(layer).toHaveCSS("border-width", "0px");
          }
          const textBox = await label.locator(".truncate").boundingBox();
          const editorLeft = await footer
            .locator("[data-composer-card] [contenteditable]")
            .evaluate(
              (node) =>
                node.getBoundingClientRect().left +
                Number.parseFloat(getComputedStyle(node).paddingLeft)
            );
          expect(textBox?.x).toBe(editorLeft);
          expect(textBox?.height).toBeLessThanOrEqual(LINE_PX);
        }
      }

      await expect(label).toHaveCSS("opacity", "0");
      expect(await fades.jsonValue()).toEqual([
        { fadeOut: false, text: expect.stringMatching(ONE) },
        { fadeOut: true, text: expect.stringMatching(MANY) },
      ]);
      expect(await layout(footer)).toEqual(idle);
    });
  });
}

test.describe("typing line with reduced motion", () => {
  test.use(REDUCED_MOTION);

  test("dots hold still at 1, 0.6 and 0.3", async ({ page }) => {
    await page.goto(`${FIXTURE}&scene=typing&${GENERAL}`);
    await expect(page.locator("[data-typing-line] [aria-live]")).toHaveText(
      ONE
    );
    const dots = page
      .locator("[data-typing-line]")
      .locator("[aria-hidden] > span:last-child > span");
    await expect(dots).toHaveCount(3);
    expect(
      await dots.evaluateAll((nodes) =>
        nodes.map((node) => ({
          animation: getComputedStyle(node).animationName,
          opacity: getComputedStyle(node).opacity,
        }))
      )
    ).toEqual([
      { animation: "none", opacity: "1" },
      { animation: "none", opacity: "0.6" },
      { animation: "none", opacity: "0.3" },
    ]);
  });
});
