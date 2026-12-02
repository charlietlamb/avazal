import { writeFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import { expectHydrated } from "../hydration";

const SHEET = "/dev/todo-sheet?board=agent-field";
const ROW = '[data-design="todo-row"]';
const CELL = '[data-cell*=":avz:"]';
const CAPY = '[role="menu"] [role="menuitem"]';
const TITLE = "Re-send the November Northwind invoices";
const SECOND = "Write the 3.2 release notes";
const FRAME_BUDGET_MS = 50;
const WARM_BUDGET_MS = 30;
const WARM_OPENS = 5;
const REFRESH_MS = 61_000;
const CAPY_ITEM = /Capy/;
const ADA_ITEM = /Ada/;

const cell = (page: Page, title: string) =>
  page.locator(ROW).filter({ hasText: title }).locator(CELL).first();

const openSheet = async (page: Page) => {
  await page.goto(SHEET);
  await expect(page.getByText(TITLE).first()).toBeVisible({ timeout: 60_000 });
  await expectHydrated(page.getByRole("button", { name: "Display" }));
};

const armPaint = (page: Page) =>
  page.evaluate((selector) => {
    const timing = { start: 0, painted: 0, loading: false };
    Reflect.set(window, "agentPaint", timing);
    const shown = (element: Element, text: string) =>
      element.checkVisibility() && (element.textContent ?? "").includes(text);
    const afterPaint = new MessageChannel();
    afterPaint.port1.onmessage = () => {
      performance.mark("agent-message");
      timing.loading ||= [...document.querySelectorAll('[role="menu"]')].some(
        (menu) => shown(menu, "Loading agents")
      );
      if (
        [...document.querySelectorAll(selector)].some((item) =>
          shown(item, "Capy")
        )
      ) {
        timing.painted = performance.now();
        return;
      }
      requestAnimationFrame(nextFrame);
    };
    const nextFrame = () => {
      performance.mark("agent-raf");
      afterPaint.port2.postMessage(null);
    };
    document.addEventListener(
      "pointerdown",
      () => {
        performance.mark("agent-input");
        timing.start = performance.now();
        requestAnimationFrame(nextFrame);
      },
      { capture: true, once: true }
    );
  }, CAPY);

const paintedIn = async (page: Page) => {
  await expect
    .poll(() =>
      page.evaluate(
        () => (Reflect.get(window, "agentPaint") as { painted: number }).painted
      )
    )
    .toBeGreaterThan(0);
  return page.evaluate(() => {
    const { loading, painted, start } = Reflect.get(window, "agentPaint") as {
      loading: boolean;
      painted: number;
      start: number;
    };
    return { loading, ms: painted - start };
  });
};

const handoff = (page: Page) =>
  page.getByRole("dialog", { name: "Agent handoff" });

const chooseAgent = (page: Page) =>
  handoff(page)
    .getByRole("button", { name: "Choose agent", exact: true })
    .click();

const closeAgentMenu = async (page: Page) => {
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
};

const closeHandoff = async (page: Page) => {
  await page.keyboard.press("Escape");
  await expect(handoff(page)).toHaveCount(0);
};

const timedOpen = async (page: Page) => {
  await armPaint(page);
  await chooseAgent(page);
  const opened = await paintedIn(page);
  await page.getByRole("menuitem", { name: CAPY_ITEM }).hover();
  await expect(
    page.getByRole("menuitemcheckbox", { name: ADA_ITEM })
  ).toBeVisible();
  await closeAgentMenu(page);
  return opened;
};

const captains = (page: Page, change: "add" | "remove") =>
  page.evaluate((value) => {
    const hook: unknown = Reflect.get(window, "todoSheetCaptain");
    if (typeof hook === "function") {
      hook(value);
    }
  }, change);

test.use({ viewport: { width: 1440, height: 900 } });

test("captain rows paint within a frame budget once the directory has loaded", async ({
  page,
}, info) => {
  await openSheet(page);
  await cell(page, TITLE).click();
  const cdp = await page.context().newCDPSession(page);
  const events: Record<string, string>[] = [];
  cdp.on("Tracing.dataCollected", ({ value }) => events.push(...value));
  await cdp.send("Tracing.start", { categories: "devtools.timeline,disabled-by-default-devtools.timeline,blink.user_timing,blink,cc,latencyInfo,v8.execute" });
  const cold = await timedOpen(page);
  const warm: Awaited<ReturnType<typeof timedOpen>>[] = [];
  for (let open = 0; open < WARM_OPENS; open += 1) {
    warm.push(await timedOpen(page));
  }
  await closeHandoff(page);
  await cell(page, SECOND).click();
  const other = await timedOpen(page);
  const finished = new Promise<void>((resolve) => cdp.once("Tracing.tracingComplete", () => resolve()));
  await cdp.send("Tracing.end");
  await finished;
  await writeFile(info.outputPath("timeline.json"), JSON.stringify(events));
  const warmMs = warm.map(({ ms }) => ms).toSorted((a, b) => a - b);
  const warmMedian = warmMs[Math.floor(warmMs.length / 2)] ?? 0;
  info.annotations.push({
    type: "agent-menu",
    description: JSON.stringify({ cold, warmMs, other }),
  });
  for (const { loading, ms } of [cold, ...warm, other]) {
    expect(loading).toBe(false);
    expect(ms).toBeLessThan(FRAME_BUDGET_MS);
  }
  expect(
    warmMedian,
    `warm reopen median ${warmMedian} ms (${warmMs.join(", ")})`
  ).toBeLessThan(WARM_BUDGET_MS);
});

test("the directory picks up a captain added or removed in the harness", async ({
  page,
}) => {
  await page.clock.install();
  await openSheet(page);
  const menu = page.getByRole("menu").last();
  const open = async () => {
    await cell(page, TITLE).click();
    await chooseAgent(page);
    await page.getByRole("menuitem", { name: CAPY_ITEM }).hover();
  };
  const close = async () => {
    await closeAgentMenu(page);
    await closeHandoff(page);
  };
  await open();
  await expect(menu).not.toContainText("Cleo");
  await close();

  await captains(page, "add");
  await page.clock.fastForward(REFRESH_MS);
  await open();
  await expect(menu).toContainText("Cleo");
  await close();

  await captains(page, "remove");
  await page.clock.fastForward(REFRESH_MS);
  await open();
  await expect(menu).toContainText("Ada");
  await expect(menu).not.toContainText("Cleo");
});

for (const theme of ["light", "dark"]) {
  test(`the pick menu lists captains in ${theme}`, async ({ page }, info) => {
    await page.addInitScript((value) => {
      localStorage.setItem("theme", value);
    }, theme);
    await openSheet(page);
    await cell(page, TITLE).click();
    await chooseAgent(page);
    await page.getByRole("menuitem", { name: CAPY_ITEM }).hover();
    await expect(
      page.getByRole("menuitemcheckbox", { name: ADA_ITEM })
    ).toBeVisible();
    const path = info.outputPath(`agent-pick-captains-${theme}.png`);
    await page.screenshot({ animations: "disabled", path });
    await info.attach(`agent-pick-captains-${theme}`, {
      path,
      contentType: "image/png",
    });
  });
}
