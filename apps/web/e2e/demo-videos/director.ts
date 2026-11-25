import type { Locator, Page } from "@playwright/test";
import { glide, keystrokeDelay, type Point, seeded } from "./glide";
import type { LiveEvent } from "./live";
import { fireLive } from "./live";
import { showCaption } from "./overlay";

export type Target = (page: Page) => Locator;

const SETTLE_TIMEOUT_MS = 20_000;
const LIVE_TIMEOUT_MS = 30_000;
const STABLE_READS = 3;
const READ_INTERVAL_MS = 60;
const EDGE = 96;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const sameBox = (
  a: { x: number; y: number; width: number; height: number } | null,
  b: { x: number; y: number; width: number; height: number } | null
) =>
  a !== null &&
  b !== null &&
  Math.abs(a.x - b.x) < 0.5 &&
  Math.abs(a.y - b.y) < 0.5 &&
  Math.abs(a.width - b.width) < 0.5 &&
  Math.abs(a.height - b.height) < 0.5;

export class Director {
  readonly page: Page;
  private cursor: Point;
  private readonly random: () => number;

  constructor(page: Page, seed: string) {
    this.page = page;
    const viewport = page.viewportSize() ?? { width: 1920, height: 1080 };
    this.cursor = { x: viewport.width * 0.58, y: viewport.height * 0.62 };
    this.random = seeded(seed);
  }

  async park() {
    await this.page.mouse.move(this.cursor.x, this.cursor.y);
  }

  async settle(target: Target, timeout = SETTLE_TIMEOUT_MS) {
    const locator = target(this.page).first();
    await locator.waitFor({ state: "visible", timeout });
    await this.stable(locator, timeout);
    return locator;
  }

  async quiet(timeout = SETTLE_TIMEOUT_MS) {
    await this.page.evaluate(() => document.fonts.ready);
    await this.page
      .locator("[data-skeleton]:visible")
      .first()
      .waitFor({ state: "hidden", timeout });
  }

  async moveTo(target: Target) {
    const locator = await this.settle(target);
    await this.reveal(locator);
    const box = await locator.boundingBox();
    if (box === null) {
      throw new Error("target has no box");
    }
    const point = {
      x: box.x + Math.min(box.width / 2, 24 + box.width * 0.2),
      y: box.y + box.height / 2,
    };
    await glide(this.page, this.cursor, point, this.random);
    this.cursor = point;
    return locator;
  }

  async click(target: Target) {
    await this.moveTo(target);
    await this.hold(150 + this.random() * 90);
    await this.page.mouse.down();
    await sleep(70 + this.random() * 40);
    await this.page.mouse.up();
  }

  async type(text: string) {
    for (const char of text) {
      await this.page.keyboard.type(char);
      await sleep(keystrokeDelay(char, this.random));
    }
  }

  async press(key: string) {
    await this.page.keyboard.press(key.replace("Mod+", "Meta+"));
  }

  hold(ms: number) {
    return this.page.waitForTimeout(ms);
  }

  caption(title: string | null, detail?: string) {
    return showCaption(this.page, title, detail);
  }

  fire(event: LiveEvent) {
    return fireLive(event);
  }

  async untilChanged(target: Target, act: () => Promise<unknown>) {
    const locator = target(this.page).first();
    const before = await locator.textContent();
    await act();
    const deadline = Date.now() + LIVE_TIMEOUT_MS;
    while ((await locator.textContent()) === before) {
      if (Date.now() > deadline) {
        throw new Error("the live event never showed up");
      }
      await sleep(READ_INTERVAL_MS);
    }
    await this.stable(locator, SETTLE_TIMEOUT_MS);
  }

  async scrollTo(target: Target) {
    const locator = await this.settle(target);
    await this.reveal(locator, true);
  }

  private async reveal(locator: Locator, always = false) {
    const box = await locator.boundingBox();
    const viewport = this.page.viewportSize();
    if (box === null || viewport === null) {
      return;
    }
    const inView =
      box.y >= EDGE && box.y + box.height <= viewport.height - EDGE;
    if (inView && !always) {
      return;
    }
    await locator.evaluate((element) =>
      element.scrollIntoView({ behavior: "smooth", block: "center" })
    );
    await this.stable(locator, SETTLE_TIMEOUT_MS);
  }

  private async stable(locator: Locator, timeout: number) {
    const deadline = Date.now() + timeout;
    let previous = await locator.boundingBox();
    let reads = 0;
    while (reads < STABLE_READS && Date.now() < deadline) {
      await sleep(READ_INTERVAL_MS);
      const next = await locator.boundingBox();
      reads = sameBox(previous, next) ? reads + 1 : 0;
      previous = next;
    }
  }
}
