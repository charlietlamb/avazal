import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { MEDIA_CHANNEL as MEDIA } from "@avazal/fixtures/chat-board-media";
import { expect, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  chatSidebar,
  message,
  openChat,
  prepareChat,
  threadPane,
} from "../chat";
import { REDUCED_MOTION } from "../motion";

const SEED_SCRIPT = fileURLToPath(
  new URL("../../../server/scripts/seed-chat.ts", import.meta.url)
);
const ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const OTHER = "design";
const SETTLE_MS = 2000;
const MIN_FRAMES = 10;
const CONVERSATION_HREF = /conversation=/;

test.use({
  ...REDUCED_MOTION,
  storageState: CHAT_STATE,
  viewport: { width: 1440, height: 900 },
});

const seedMedia = () =>
  execFileSync("bun", ["run", SEED_SCRIPT, "media"], {
    cwd: ROOT,
    env: process.env,
    stdio: "pipe",
  });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
  seedMedia();
});

interface Sample {
  readonly at: number;
  readonly first: string | null;
  readonly loaded: number;
  readonly rects: Record<string, string>;
  readonly scrollTop: number | null;
}

interface SampleWindow {
  __samples?: Sample[];
  __sampling?: boolean;
}

const startSampling = (page: Page, selector: string) =>
  page.evaluate((selector) => {
    const store = window as SampleWindow;
    store.__samples = [];
    store.__sampling = true;
    const box = (element: Element) => {
      const rect = element.getBoundingClientRect();
      return `top=${Math.round(rect.top * 10) / 10} height=${Math.round(rect.height * 10) / 10}`;
    };
    const tick = () => {
      if (!store.__sampling) {
        return;
      }
      const scope = [...document.querySelectorAll(selector)].at(-1);
      const scroller =
        scope?.querySelector("[data-message]")?.closest(".overflow-y-auto") ??
        null;
      const top = scroller?.getBoundingClientRect().top ?? 0;
      const rects: Record<string, string> = {};
      let first: string | null = null;
      let loaded = 0;
      for (const row of scope?.querySelectorAll("[data-message]") ?? []) {
        const id = row.getAttribute("data-message") ?? "";
        const rect = row.getBoundingClientRect();
        if (rect.height === 0) {
          continue;
        }
        rects[`row:${id}`] = box(row);
        if (first === null && rect.bottom > top) {
          first = id;
        }
      }
      for (const image of scope?.querySelectorAll(
        "[data-message] [data-media-tile]"
      ) ?? []) {
        const id = image
          .closest("[data-message]")
          ?.getAttribute("data-message");
        rects[`tile:${id}:${image.getAttribute("data-media-tile")}`] =
          box(image);
        const img = image.querySelector("img");
        if (img?.complete === true && img.naturalWidth > 0) {
          loaded += 1;
        }
      }
      store.__samples?.push({
        at: Math.round(performance.now()),
        first,
        loaded,
        rects,
        scrollTop: scroller === null ? null : Math.round(scroller.scrollTop),
      });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, selector);

const stopSampling = (page: Page) =>
  page.evaluate(() => {
    const store = window as SampleWindow;
    store.__sampling = false;
    return store.__samples ?? [];
  });

const movements = (samples: readonly Sample[]) => {
  const seen = new Map<string, { frame: number; value: string }>();
  const moved: string[] = [];
  samples.forEach((sample, frame) => {
    for (const [key, value] of Object.entries(sample.rects)) {
      const previous = seen.get(key);
      if (previous !== undefined && previous.value !== value) {
        moved.push(
          `${key} frame ${previous.frame}→${frame}: ${previous.value} → ${value}`
        );
      }
      seen.set(key, { frame, value });
    }
  });
  return moved;
};

const report = (name: string, samples: readonly Sample[]) => {
  const before = new Set(Object.keys(samples[0]?.rects ?? {}));
  const appeared = samples.findIndex((sample) =>
    Object.keys(sample.rects).some(
      (key) => key.startsWith("tile:") && !before.has(key)
    )
  );
  const scrolls = samples
    .map((sample) => sample.scrollTop)
    .filter((value, index, all) => index === 0 || value !== all[index - 1]);
  const firsts = samples
    .map((sample) => sample.first)
    .filter((value, index, all) => index === 0 || value !== all[index - 1]);
  const moved = movements(samples);
  console.log(
    JSON.stringify({
      flow: name,
      frames: samples.length,
      appearedAt: appeared,
      framesAfter: samples.length - appeared,
      tiles: Object.keys(samples.at(-1)?.rects ?? {}).filter((key) =>
        key.startsWith("tile:")
      ).length,
      loaded: samples.at(-1)?.loaded,
      scrollTops: scrolls,
      firstRows: firsts,
      moved: moved.slice(0, 12),
      movedCount: moved.length,
    })
  );
  expect(appeared).toBeGreaterThanOrEqual(0);
  expect(samples.length - appeared).toBeGreaterThanOrEqual(MIN_FRAMES);
  expect(moved).toEqual([]);
};

const measure = async (
  page: Page,
  name: string,
  scope: string,
  act: () => Promise<void>
) => {
  await startSampling(page, scope);
  await act();
  await page.waitForTimeout(SETTLE_MS);
  const samples = await stopSampling(page);
  report(name, samples);
  expect(samples.at(-1)?.loaded ?? 0).toBeGreaterThan(0);
};

const MAIN = '[data-pane-card="main"]';
const PANE = 'section[aria-label="Split pane"]';
const ALL = "/w/chat?tab=all";

const linkTo = (page: Page, name: string) =>
  chatSidebar(page).getByRole("link", { name: new RegExp(`^${name}(\\s|$)`) });

const openConversation = async (page: Page, name: string) => {
  await linkTo(page, name).click();
  await expect(
    page.getByRole("textbox", { name: `Message #${name}` })
  ).toBeVisible();
};

test("opening an image-heavy channel lands at the bottom and nothing moves", async ({
  page,
}) => {
  await openChat(page, ALL);
  await openConversation(page, OTHER);
  await measure(page, "open", MAIN, () => openConversation(page, MEDIA));
  await expect(page.getByText("Image unavailable")).toHaveCount(0);
});

test("switching back from the sidebar keeps every row and tile still", async ({
  page,
}) => {
  await openChat(page, ALL);
  await openConversation(page, MEDIA);
  await page.waitForTimeout(SETTLE_MS);
  await openConversation(page, OTHER);
  await measure(page, "sidebar switch", MAIN, () =>
    openConversation(page, MEDIA)
  );
});

test("switching from the palette keeps every row and tile still", async ({
  page,
}) => {
  await openChat(page, ALL);
  await openConversation(page, OTHER);
  await measure(page, "palette switch", MAIN, async () => {
    await page.keyboard.press("ControlOrMeta+k");
    const menu = page.getByRole("dialog", { name: "Command menu" });
    await menu.getByRole("combobox").fill(MEDIA);
    await expect(
      menu.getByRole("option", { name: MEDIA }).first()
    ).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("textbox", { name: `Message #${MEDIA}` })
    ).toBeVisible();
  });
});

test("a split pane of images lands at rest", async ({ page }) => {
  seedMedia();
  await openChat(page);
  await expect(linkTo(page, MEDIA)).toHaveAttribute("href", CONVERSATION_HREF);
  await openConversation(page, OTHER);
  await linkTo(page, MEDIA).hover();
  await page.waitForTimeout(300);
  await measure(page, "split pane", PANE, async () => {
    await linkTo(page, MEDIA).click({ modifiers: ["Alt"] });
    await expect(
      page.locator(PANE).getByRole("textbox", { name: `Message #${MEDIA}` })
    ).toBeVisible();
  });
});

test("a thread of images opens with every reply image loaded and still", async ({
  page,
}) => {
  await openChat(page, ALL);
  await openConversation(page, MEDIA);
  await page.waitForTimeout(SETTLE_MS);
  await measure(page, "thread", "[data-pane-surface] aside", async () => {
    await message(page, "Thread with screenshots")
      .getByRole("link", { name: "3 replies" })
      .click();
    await expect(threadPane(page)).toBeVisible();
  });
  await expect(threadPane(page).getByText("Image unavailable")).toHaveCount(0);
});
