import { expect, type Locator, type Page, test } from "@playwright/test";
import { makeRng, type Rng } from "../fuzz/rng";

const SEEDS = (process.env.PANE_HOVER_FUZZ_SEEDS ?? "4,5,17,29,41,53,67")
  .split(",")
  .map(Number);
const STEPS = Number(process.env.PANE_HOVER_FUZZ_STEPS ?? 14);
const BOARDS = [
  "05-views-item-open",
  "13-data-narrow-window",
  "33-editing-read-only-list",
  "44-pane-empty-item",
  "schema-variation",
  "schema-variation-read-only",
] as const;
const WIDTHS = [1176, 900] as const;
const BLEED = 8;
const TITLE_BLEED = 6;
const SETTLE_MS = 160;
const TOLERANCE = 0.5;

type Action = "hover" | "press" | "focus" | "open" | "title";
type Board = (typeof BOARDS)[number];

const ACTIONS: readonly (readonly [Action, number])[] = [
  ["hover", 5],
  ["press", 2],
  ["focus", 2],
  ["open", 2],
  ["title", 1],
];

interface Box {
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
}

interface Look {
  readonly background: string;
  readonly cursor: string;
  readonly hint: string | null;
  readonly lane: Box;
  readonly ring: string;
  readonly row: Box;
  readonly text: Box | null;
}

interface Run {
  readonly board: Board;
  readonly log: string[];
  readonly page: Page;
  readonly pane: Locator;
  readonly rng: Rng;
  readonly tokens: Readonly<Record<string, string>>;
}

const readTokens = (page: Page) =>
  page.evaluate(() => {
    const probe = document.createElement("div");
    document.body.append(probe);
    const resolve = (property: string, value: string) => {
      probe.style.setProperty(property, value);
      return getComputedStyle(probe).getPropertyValue(property);
    };
    const tokens = {
      none: resolve("background-color", "transparent"),
      hover: resolve("background-color", "var(--alpha-4)"),
      press: resolve("background-color", "var(--alpha-8)"),
      open: resolve("background-color", "var(--selected)"),
      muted: resolve("color", "var(--ink-muted)"),
    };
    probe.remove();
    return tokens;
  });

const lookOf = (lane: Locator): Promise<Look> =>
  lane.evaluate((element) => {
    const anchor = (
      element.closest(
        '[data-design="todo-pane-field"], [data-design="todo-pane-title"]'
      ) ?? element
    ).getBoundingClientRect();
    const box = (rect: DOMRect) => ({
      bottom: rect.bottom - anchor.top,
      left: rect.left - anchor.left,
      right: rect.right - anchor.left,
      top: rect.top - anchor.top,
    });
    const style = getComputedStyle(element);
    const range = document.createRange();
    range.selectNodeContents(element);
    const text = range.getBoundingClientRect();
    const hint = element.querySelector(".text-ink-faint");
    return {
      background: style.backgroundColor,
      cursor: style.cursor,
      hint: hint === null ? null : getComputedStyle(hint).color,
      lane: box(element.getBoundingClientRect()),
      ring: style.boxShadow,
      row: box(anchor),
      text: text.width === 0 ? null : box(text),
    };
  });

const near = (a: number, b: number) => Math.abs(a - b) <= TOLERANCE;

const openPane = async (page: Page, board: Board, item: number) => {
  await page.goto(
    `/dev/todo-sheet?board=${board}&item=F0TODOSHEET:Rec${String(item).padStart(3, "0")}`
  );
  const pane = page.locator('[data-design="todo-pane"]');
  await pane.waitFor({ timeout: 60_000 });
  await page.mouse.move(1, 1);
  return pane;
};

const checkGeometry = async (run: Run, row: Locator, idle: Look, now: Look) => {
  const label = await row.locator("dt").innerText();
  const where = `${run.board} · ${label}`;
  const facts = JSON.stringify({ idle, now });
  if (idle.text !== null && now.text !== null) {
    expect(
      Math.abs(idle.text.left - now.text.left) +
        Math.abs(idle.text.top - now.text.top),
      `${where}: text moved ${facts}`
    ).toBeLessThanOrEqual(TOLERANCE);
  }
  expect(
    now.lane.right,
    `${where}: tile past the content edge ${facts}`
  ).toBeLessThanOrEqual(now.row.right + TOLERANCE);
  expect(
    now.lane.top + TOLERANCE,
    `${where}: tile above its row ${facts}`
  ).toBeGreaterThanOrEqual(now.row.top);
  expect(
    now.lane.bottom - TOLERANCE,
    `${where}: tile below its row ${facts}`
  ).toBeLessThanOrEqual(now.row.bottom);
};

const editable = (lane: Locator) =>
  lane.evaluate(
    (element) => element instanceof HTMLButtonElement && !element.disabled
  );

const step = async (run: Run, index: number) => {
  const { page, pane, rng, tokens } = run;
  await page.mouse.move(1, 1);
  await page.waitForFunction(
    () =>
      document.querySelector(
        '[role="menu"], [data-design="todo-date-picker"], [data-popup-open]'
      ) === null
  );
  await page.waitForTimeout(SETTLE_MS);
  await page.evaluate(() => {
    for (const lane of document.querySelectorAll("[data-fuzz-lane]")) {
      lane.removeAttribute("data-fuzz-lane");
    }
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  });
  await page.waitForTimeout(SETTLE_MS);
  const action = rng.weighted(ACTIONS);
  if (action === "title") {
    const title = pane.locator('[data-design="todo-pane-title"] button').last();
    if ((await title.count()) === 0) {
      return;
    }
    const idle = await lookOf(title);
    await title.hover();
    await page.waitForTimeout(SETTLE_MS);
    const now = await lookOf(title);
    run.log.push(`${index} title hover`);
    expect(
      near(idle.text?.left ?? 0, now.text?.left ?? 0),
      "title text moved"
    ).toBe(true);
    if (now.text !== null) {
      expect(
        near(now.lane.left + TITLE_BLEED, now.text.left),
        `title bleed ${JSON.stringify(now)}`
      ).toBe(true);
    }
    expect(now.background).toBe(
      (await editable(title)) ? tokens.hover : tokens.none
    );
    await page.mouse.move(1, 1);
    return;
  }
  const rows = pane.locator('[data-design="todo-pane-field"]');
  const row = rows.nth(rng.int(0, (await rows.count()) - 1));
  await row
    .locator("dd > *")
    .first()
    .evaluate((element) => element.setAttribute("data-fuzz-lane", ""));
  const lane = row.locator("[data-fuzz-lane]");
  const label = await row.locator("dt").innerText();
  run.log.push(`${index} ${action} ${label}`);
  const idle = await lookOf(lane);
  const live = await editable(lane);
  expect(idle.background, `${label}: idle fill`).toBe(tokens.none);
  if (!live) {
    await lane.hover();
    await page.waitForTimeout(SETTLE_MS);
    const now = await lookOf(lane);
    expect(now.background, `${label}: read-only fill`).toBe(tokens.none);
    expect(now.cursor, `${label}: read-only cursor`).not.toBe("pointer");
    await page.mouse.move(1, 1);
    return;
  }
  expect(
    near(idle.lane.left + BLEED, idle.text?.left ?? idle.lane.left + BLEED),
    `${label}: 8px bleed`
  ).toBe(true);
  if (action === "hover") {
    await lane.hover();
    await page.waitForTimeout(SETTLE_MS);
    const now = await lookOf(lane);
    await checkGeometry(run, row, idle, now);
    expect(now.background, `${label}: hover fill`).toBe(tokens.hover);
    if (now.hint !== null) {
      expect(now.hint, `${label}: hint lifts`).toBe(tokens.muted);
    }
  }
  if (action === "press") {
    await lane.hover();
    await page.mouse.down();
    await page.waitForTimeout(SETTLE_MS);
    const opensOnPress = (await lane.getAttribute("data-popup-open")) !== null;
    await expect
      .poll(async () => (await lookOf(lane)).background, {
        message: `${label}: press fill`,
      })
      .toBe(opensOnPress ? tokens.open : tokens.press);
    await checkGeometry(run, row, idle, await lookOf(lane));
    await page.mouse.move(1, 1);
    await page.mouse.up();
    await page.keyboard.press("Escape");
  }
  if (action === "focus") {
    await lane.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await page.waitForTimeout(SETTLE_MS);
    const focused = await lane.evaluate(
      (element) => element === document.activeElement
    );
    if (focused) {
      const now = await lookOf(lane);
      await checkGeometry(run, row, idle, now);
      expect(now.background, `${label}: focus fill`).toBe(tokens.hover);
      expect(now.ring, `${label}: focus ring`).toContain("inset");
    }
    await lane.blur();
  }
  if (action === "open") {
    const popup = await lane.getAttribute("aria-haspopup");
    await lane.click();
    await page.waitForTimeout(SETTLE_MS);
    const card = await row.locator('[contenteditable="true"]').count();
    if (card === 0 && (await lane.count()) === 1) {
      const now = await lookOf(lane);
      await checkGeometry(run, row, idle, now);
      expect(
        [tokens.open, tokens.press],
        `${label}: open or editing fill`
      ).toContain(now.background);
    }
    await page.keyboard.press("Escape");
    await page.mouse.move(1, 1);
    await page.waitForTimeout(SETTLE_MS * 2);
    if (popup !== null) {
      const after = await lookOf(lane);
      const refocused = await lane.evaluate((element) =>
        element.matches(":focus-visible")
      );
      expect(after.background, `${label}: fill after Escape`).toBe(
        refocused ? tokens.hover : tokens.none
      );
      if (refocused) {
        expect(after.ring, `${label}: focus ring after Escape`).toContain(
          "inset"
        );
      }
    }
  }
  await page.mouse.move(1, 1);
};

for (const seed of SEEDS) {
  test(`pane hover fuzz seed ${seed}`, async ({ browser }) => {
    const rng = makeRng(seed * 7919);
    const board = rng.pick(BOARDS);
    const scheme = rng.pick(["dark", "light"] as const);
    const width = rng.pick(WIDTHS);
    const item = board === "44-pane-empty-item" ? 3 : rng.int(1, 8);
    const context = await browser.newContext({
      colorScheme: scheme,
      viewport: { width, height: 900 },
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const pane = await openPane(page, board, item);
    const run: Run = {
      board,
      log: [`seed ${seed} · ${board} · ${scheme} · ${width}px · item ${item}`],
      page,
      pane,
      rng,
      tokens: await readTokens(page),
    };
    try {
      for (let index = 0; index < STEPS; index++) {
        await step(run, index);
      }
      expect(errors).toEqual([]);
    } catch (error) {
      await pane.screenshot({
        path: test.info().outputPath(`seed-${seed}-failure.png`),
      });
      throw new Error(`${run.log.join("\n")}\n${String(error)}`);
    } finally {
      await context.close();
    }
  });
}
