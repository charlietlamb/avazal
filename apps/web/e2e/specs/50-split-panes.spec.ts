import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  chatSidebar,
  message,
  openChat,
  prepareChat,
  sidebarLink,
  threadPane,
} from "../chat";
import { FULL_MOTION, REDUCED_MOTION } from "../motion";
import { cardLuma, edgeSteps, planeFrames } from "../plane-frames";
import {
  movementsAfterAppearing,
  startFrames,
  stopFrames,
} from "../transitions";

/* PANES_VIDEO=1 records each flow at real speed for review. */
const RECORDING = Boolean(process.env.PANES_VIDEO);
const VIEWPORT = { width: 1440, height: 900 };
const CONVERSATION_URL = /conversation=/;
const NOTIFICATIONS_TILE = /^Notifications/;
const DESIGN_ROW = /^design\b/;
const FILES_PANEL = /panel=files/;
const ANY_PANEL = /panel=/;

test.use({
  storageState: CHAT_STATE,
  colorScheme: (process.env.PANES_SCHEME as "dark" | "light") ?? "dark",
  viewport: VIEWPORT,
  ...(RECORDING
    ? {
        video: { mode: "on", size: VIEWPORT },
        ...FULL_MOTION,
      }
    : {}),
});

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

/* Videos carry no system pointer, so recordings draw one that follows the mouse. */
const showPointer = () => {
  const dot = document.createElement("div");
  dot.style.cssText =
    "position:fixed;z-index:2147483647;left:0;top:0;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;background:rgba(255,255,255,.85);box-shadow:0 0 0 2px rgba(0,0,0,.55);pointer-events:none;transition:transform 80ms";
  /* Attached outside <body> on first use so it never disturbs hydration. */
  const move = (event: MouseEvent) => {
    if (!dot.isConnected) {
      document.documentElement.append(dot);
    }
    dot.style.left = `${event.clientX}px`;
    dot.style.top = `${event.clientY}px`;
  };
  addEventListener("mousemove", move, true);
  addEventListener(
    "mousedown",
    () => (dot.style.transform = "scale(.7)"),
    true
  );
  addEventListener("mouseup", () => (dot.style.transform = ""), true);
};

test.beforeEach(async ({ page }) => {
  if (RECORDING) {
    await page.addInitScript(showPointer);
  }
});

const pause = (page: Page, ms = 600) =>
  RECORDING ? page.waitForTimeout(ms) : Promise.resolve();

interface Point {
  readonly x: number;
  readonly y: number;
}

const center = async (target: Locator): Promise<Point> => {
  const box = await target.boundingBox();
  expect(box).not.toBeNull();
  return {
    x: (box?.x ?? 0) + (box?.width ?? 0) / 2,
    y: (box?.y ?? 0) + (box?.height ?? 0) / 2,
  };
};

const glide = async (page: Page, from: Point, to: Point) => {
  const steps = RECORDING ? 40 : 12;
  for (let step = 1; step <= steps; step++) {
    await page.mouse.move(
      from.x + ((to.x - from.x) * step) / steps,
      from.y + ((to.y - from.y) * step) / steps
    );
    if (RECORDING) {
      await page.waitForTimeout(12);
    }
  }
};

/* Presses at `from`, glides to `to` and leaves the drag in flight. */
const startDrag = async (page: Page, from: Point, to: Point) => {
  await page.mouse.move(from.x, from.y);
  await pause(page, 300);
  await page.mouse.down();
  await glide(page, from, to);
};

const finishDrag = async (page: Page) => {
  await pause(page, 500);
  await page.mouse.up();
  await expect(page.locator("html[data-layout-motion]")).toHaveCount(0);
  await pause(page, 700);
};

const panes = (page: Page) => page.locator("[data-pane-surface]");
const pane = (page: Page, title: string) =>
  panes(page).filter({
    has: page.locator("[data-pane-title]", { hasText: title }),
  });
const titles = (page: Page) =>
  page.locator("[data-pane-grid] [data-pane-title]").allTextContents();
const dropZone = (page: Page) => page.locator("[data-pane-drop-zone]");
const zoneBox = async (page: Page) => {
  const box = await dropZone(page).boundingBox();
  expect(box, "drop preview").not.toBeNull();
  return box ?? { x: 0, y: 0, width: 0, height: 0 };
};
const landsOn = async (
  zone: Awaited<ReturnType<typeof zoneBox>>,
  target: Locator
) => {
  const box = await target.boundingBox();
  for (const key of ["x", "y", "width", "height"] as const) {
    expect(Math.abs((box?.[key] ?? 0) - zone[key]), key).toBeLessThan(1.5);
  }
};
const right = async (target: Locator) => {
  const box = await target.boundingBox();
  return (box?.x ?? 0) + (box?.width ?? 0);
};
const mainCard = (page: Page) => page.locator('[data-pane-card="main"]');
const header = (page: Page, title: string) =>
  pane(page, title).locator("[data-pane-drag] [data-pane-title]");

const openDesign = async (page: Page) => {
  await openChat(page);
  await sidebarLink(page, "design").click();
  await expect(page).toHaveURL(CONVERSATION_URL);
  await expect(mainCard(page)).toContainText("Message #design");
  await pause(page);
};

const toggleSidebar = async (page: Page, state: "collapsed" | "expanded") => {
  const sidebar = page.locator('[data-slot="sidebar"][data-state]').first();
  await expect(async () => {
    await page.keyboard.press("ControlOrMeta+b");
    await expect(sidebar).toHaveAttribute("data-state", state, {
      timeout: 1000,
    });
  }).toPass();
  await pause(page, 500);
};

const altOpen = async (page: Page, name: string) => {
  await sidebarLink(page, name).hover();
  await pause(page, 300);
  await sidebarLink(page, name).click({ modifiers: ["Alt"] });
  await expect(pane(page, name)).toBeVisible();
  await pause(page);
};

test("a conversation opened in a pane lands at rest and never moves after", async ({
  page,
}) => {
  await openDesign(page);
  await startFrames(page, [
    { key: "row", selector: "[data-pane-surface] [data-message]" },
  ]);
  await altOpen(page, "eng");
  await page.waitForTimeout(800);
  const frames = await stopFrames(page);
  expect(frames.some((frame) => Object.keys(frame).length > 0)).toBe(true);
  expect(movementsAfterAppearing(frames)).toEqual([]);
});

const layoutMotion = async (page: Page, act: () => Promise<void>) => {
  const seen = page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        const found = new Set<string>();
        const started = performance.now();
        const tick = () => {
          for (const animation of document.getAnimations()) {
            const pseudo = (animation.effect as KeyframeEffect | null)
              ?.pseudoElement;
            if (pseudo?.startsWith("::view-transition")) {
              found.add(
                `${pseudo} ${(animation as CSSAnimation).animationName} ${animation.effect?.getTiming().duration}`
              );
            }
          }
          if (performance.now() - started < 700) {
            requestAnimationFrame(tick);
            return;
          }
          resolve([...found]);
        };
        requestAnimationFrame(tick);
      })
  );
  await act();
  return seen;
};

const sidebarToggle = (page: Page) =>
  page
    .locator(
      'button[aria-label="Toggle sidebar"]:not([data-slot="sidebar"][data-state="collapsed"] *)'
    )
    .first();

interface Edges {
  readonly card: number;
  readonly column: number;
}

/* Pauses the next layout transition and seeks it in 2% steps, reading where
   the main card's left edge and the centred column's left edge are painted. */
const sidebarFrames = async (page: Page) => {
  const edges = () =>
    page.evaluate((): Edges => {
      const card = document.querySelector('[data-pane-card="main"]');
      const column = card?.querySelector(".max-w-reading");
      return {
        card: card?.getBoundingClientRect().left ?? 0,
        column: column?.getBoundingClientRect().left ?? 0,
      };
    });
  const before = await edges();
  await page.evaluate(() => {
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = ((update: () => void) => {
      document.startViewTransition = start;
      const html = document.documentElement;
      const card = document.querySelector('[data-pane-card="main"]');
      const column = card?.querySelector(".max-w-reading");
      const scroller = column?.parentElement;
      /* A match-element group can't be read by name, so a column that has its
         own group gets a readable one; without a group nothing changes. */
      const grouped =
        scroller !== null &&
        scroller !== undefined &&
        getComputedStyle(scroller).viewTransitionName !== "none";
      if (grouped) {
        scroller.style.viewTransitionName = "sidebar-column";
      }
      const transition = start(update);
      transition.finished.finally(() =>
        scroller?.style.removeProperty("view-transition-name")
      );
      transition.ready.then(() => {
        const at = (element: Element | null | undefined) =>
          element?.getBoundingClientRect() ?? new DOMRect();
        const style = (pseudo: string) => getComputedStyle(html, pseudo);
        const x = (pseudo: string) => new DOMMatrix(style(pseudo).transform).e;
        const main = "::view-transition-group(pane-main)";
        const centre = "::view-transition-group(sidebar-column)";
        const animations = document
          .getAnimations()
          .filter((animation) =>
            (
              animation.effect as KeyframeEffect | null
            )?.pseudoElement?.startsWith("::view-transition")
          );
        const duration = Number(
          animations
            .find(
              (animation) =>
                (animation.effect as KeyframeEffect).pseudoElement === main
            )
            ?.effect?.getTiming().duration ?? 0
        );
        const inCard = at(column).left - at(card).left;
        const inScroller = at(column).left - at(scroller).left;
        const columnAt = (cardX: number) =>
          grouped
            ? cardX +
              x(centre) +
              (Number.parseFloat(style(centre).width) - at(scroller).width) /
                2 +
              inScroller
            : cardX + inCard;
        const frames: Edges[] = [];
        for (let step = 0; step <= 50; step++) {
          for (const animation of animations) {
            animation.pause();
            animation.currentTime = (duration * step) / 50;
          }
          const cardX = x(main);
          frames.push({ card: cardX, column: columnAt(cardX) });
        }
        html.dataset.sidebarFrames = JSON.stringify(frames);
        transition.skipTransition();
      });
      return transition;
    }) as typeof document.startViewTransition;
  });
  await sidebarToggle(page).click();
  const sampled = page.locator("html[data-sidebar-frames]");
  await expect(sampled).toHaveCount(1);
  const frames = JSON.parse(
    (await sampled.getAttribute("data-sidebar-frames")) ?? "[]"
  ) as Edges[];
  await page.evaluate(
    () => delete document.documentElement.dataset.sidebarFrames
  );
  const after = await edges();
  for (const edge of ["card", "column"] as const) {
    expect(
      Math.abs((frames.at(-1)?.[edge] ?? 0) - after[edge]),
      edge
    ).toBeLessThan(2);
  }
  return { before, frames };
};

const MOVING = [
  "transform",
  "translate",
  "scale",
  "rotate",
  "left",
  "right",
  "top",
  "bottom",
  "inset",
  "width",
  "height",
];

const movedProperties = async (page: Page, act: () => Promise<void>) => {
  const seen = page.evaluate(
    (moving) =>
      new Promise<string[]>((resolve) => {
        const found = new Set<string>();
        const started = performance.now();
        const tick = () => {
          for (const animation of document.getAnimations()) {
            const properties =
              animation instanceof CSSTransition
                ? [animation.transitionProperty]
                : ((animation.effect as KeyframeEffect | null)
                    ?.getKeyframes()
                    .flatMap((keyframe) => Object.keys(keyframe)) ?? []);
            for (const property of properties) {
              if (moving.includes(property)) {
                found.add(property);
              }
            }
          }
          if (performance.now() - started < 700) {
            requestAnimationFrame(tick);
            return;
          }
          resolve([...found]);
        };
        requestAnimationFrame(tick);
      }),
    MOVING
  );
  await act();
  return seen;
};

test.describe("reduced motion", () => {
  test.use(REDUCED_MOTION);

  test("reduced motion fades the new layout in over the old one in place", async ({
    page,
  }) => {
    await openDesign(page);
    expect(
      await movedProperties(page, () => sidebarToggle(page).click())
    ).toEqual([]);
    await expect(page.locator("html[data-layout-motion]")).toHaveCount(0);
    const played = await layoutMotion(page, () => sidebarToggle(page).click());
    expect(played.some((name) => name.includes(" fade-in "))).toBe(true);
    expect(played.some((name) => name.includes(" fade-out "))).toBe(false);
  });

  test("reduced motion never dims the main card, dark", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.addInitScript(() => localStorage.setItem("theme", "dark"));
    await openDesign(page);
    const flows = [
      () =>
        message(mainCard(page), "Northwind signed page is live")
          .getByRole("link", { name: "3 replies" })
          .click(),
      () =>
        threadPane(page).getByRole("button", { name: "Close pane" }).click(),
      () => sidebarToggle(page).click(),
      () => sidebarToggle(page).click(),
    ];
    for (const act of flows) {
      const lumas = await cardLuma(page, act);
      const floor = Math.min(lumas[0] ?? 0, lumas.at(-1) ?? 0);
      expect.soft(floor - Math.min(...lumas)).toBeLessThanOrEqual(2.55);
      await pause(page);
    }
  });

  test("a thread docks and undocks in place with nothing sliding", async ({
    page,
  }) => {
    await openDesign(page);
    const opened = await movedProperties(page, () =>
      message(mainCard(page), "Northwind signed page is live")
        .getByRole("link", { name: "3 replies" })
        .click()
    );
    expect(opened).toEqual([]);
    await expect(threadPane(page)).toContainText(LOOKS_GOOD);
    const closed = await movedProperties(page, () =>
      threadPane(page).getByRole("button", { name: "Close pane" }).click()
    );
    expect(closed).toEqual([]);
    await expect(panes(page)).toHaveCount(0);
  });
});

test.describe("layout motion", () => {
  test.use(FULL_MOTION);

  test("a pointer sidebar toggle glides the sidebar and cards together, the shortcut stays instant", async ({
    page,
  }) => {
    await openDesign(page);
    const clicked = await layoutMotion(page, () => sidebarToggle(page).click());
    const group = (name: string) =>
      clicked.some((played) =>
        played.startsWith(`::view-transition-group(${name})`)
      );
    expect(group("sidebar")).toBe(true);
    expect(group("pane-main")).toBe(true);
    expect(clicked).toContain(
      "::view-transition-group(sidebar) -ua-view-transition-group-anim-sidebar 240"
    );
    await expect(page.locator("html[data-layout-motion]")).toHaveCount(0);
    const reopened = await layoutMotion(page, () =>
      sidebarToggle(page).click()
    );
    expect(reopened).toContain(
      "::view-transition-group(sidebar) -ua-view-transition-group-anim-sidebar 300"
    );
    await expect(page.locator("html[data-layout-motion]")).toHaveCount(0);
    expect(
      await layoutMotion(page, () => page.keyboard.press("ControlOrMeta+b"))
    ).toEqual([]);
  });

  test("the sidebar glides the card and the centred column one way, frame by frame", async ({
    page,
  }) => {
    await page.route("**/v1/chat/preferences", async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        json: { ...(await response.json()), conversationWidth: "centred" },
      });
    });
    await openDesign(page);
    for (const leaving of [true, false]) {
      const { before, frames } = await sidebarFrames(page);
      await test.info().attach(leaving ? "close" : "open", {
        body: JSON.stringify({ before, frames }),
        contentType: "application/json",
      });
      for (const edge of ["card", "column"] as const) {
        const path = [before[edge], ...frames.map((frame) => frame[edge])];
        const travel = (path.at(-1) ?? 0) - path[0];
        expect(Math.sign(travel), `${edge} direction`).toBe(leaving ? -1 : 1);
        const steps = path.slice(1).map((at, index) => at - path[index]);
        for (const [index, step] of steps.entries()) {
          expect(
            step * Math.sign(travel),
            `${edge} frame ${index}`
          ).toBeGreaterThan(-1);
          expect(Math.abs(step), `${edge} frame ${index}`).toBeLessThan(40);
        }
      }
      await expect(page.locator("html[data-layout-motion]")).toHaveCount(0);
    }
  });

  test("a thread slides in from the edge on click and back out on close", async ({
    page,
  }) => {
    await openDesign(page);
    const opened = await layoutMotion(page, () =>
      message(mainCard(page), "Northwind signed page is live")
        .getByRole("link", { name: "3 replies" })
        .click()
    );
    expect(opened.some((name) => name.endsWith(" pane-slide-in 300"))).toBe(
      true
    );
    await expect(threadPane(page)).toContainText(LOOKS_GOOD);
    const closed = await layoutMotion(page, () =>
      threadPane(page).getByRole("button", { name: "Close pane" }).click()
    );
    expect(closed.some((name) => name.endsWith(" pane-slide-out 240"))).toBe(
      true
    );
    await expect(panes(page)).toHaveCount(0);
  });

  test("the main card and an opening thread share one edge from the first frame", async ({
    page,
  }) => {
    await openDesign(page);
    await page.evaluate(() => {
      const start = document.startViewTransition.bind(document);
      document.startViewTransition = ((update: () => void) => {
        document.startViewTransition = start;
        const transition = start(update);
        transition.ready.then(() => {
          const html = document.documentElement;
          const box = (pseudo: string) => {
            const style = getComputedStyle(html, pseudo);
            return {
              x: new DOMMatrix(style.transform).e,
              width: Number.parseFloat(style.width),
            };
          };
          let slide = "";
          for (const animation of document.getAnimations()) {
            const pseudo = (animation.effect as KeyframeEffect | null)
              ?.pseudoElement;
            if (pseudo?.startsWith("::view-transition")) {
              animation.pause();
              animation.currentTime = 1000 / 60;
              if (
                (animation as CSSAnimation).animationName === "pane-slide-in"
              ) {
                slide = pseudo;
              }
            }
          }
          const main = box("::view-transition-group(pane-main)");
          const pane = box(slide.replace("-new(", "-group(")).x + box(slide).x;
          html.dataset.firstFrame = String(
            Math.round(pane - (main.x + main.width))
          );
          transition.skipTransition();
        });
        return transition;
      }) as typeof document.startViewTransition;
    });
    await message(mainCard(page), "Northwind signed page is live")
      .getByRole("link", { name: "3 replies" })
      .click();
    const gap = Number(
      await page
        .locator("html[data-first-frame]")
        .getAttribute("data-first-frame")
    );
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThan(24);
  });

  test("a closing thread keeps its root marked until the pane has gone, then fades it", async ({
    page,
  }) => {
    await openDesign(page);
    await openThread(page, mainCard(page));
    await expect(page.locator("html[data-layout-motion]")).toHaveCount(0);
    const root = message(mainCard(page), "Northwind signed page is live");
    const id = await root.getAttribute("data-message");
    await page.evaluate((rootId) => {
      const html = document.documentElement;
      const frames: { mark: string; motion: boolean; shadow: string }[] = [];
      const started = performance.now();
      const tick = () => {
        const row = document.querySelector(
          `[data-pane-card="main"] article[data-message="${rootId}"]`
        );
        let mark = "none";
        if (row?.hasAttribute("data-thread-open")) {
          mark = "open";
        } else if (row?.hasAttribute("data-thread-fading")) {
          mark = "fading";
        }
        frames.push({
          mark,
          motion: html.hasAttribute("data-layout-motion"),
          shadow: row === null ? "" : getComputedStyle(row).boxShadow,
        });
        if (performance.now() - started < 1200) {
          requestAnimationFrame(tick);
          return;
        }
        html.dataset.markFrames = JSON.stringify(frames);
      };
      requestAnimationFrame(tick);
    }, id);
    await threadPane(page).getByRole("button", { name: "Close pane" }).click();
    const sampled = page.locator("html[data-mark-frames]");
    await expect(sampled).toHaveCount(1);
    const frames = JSON.parse(
      (await sampled.getAttribute("data-mark-frames")) ?? "[]"
    ) as { mark: string; motion: boolean; shadow: string }[];
    await test.info().attach("root-mark", {
      body: JSON.stringify(frames),
      contentType: "application/json",
    });
    const during = frames.filter((frame) => frame.motion);
    const after = frames.slice(frames.findLastIndex((f) => f.motion) + 1);
    expect(during.length).toBeGreaterThan(3);
    for (const [index, frame] of during.entries()) {
      expect(frame.mark, `close frame ${index}`).toBe("open");
    }
    expect(after.map((frame) => frame.mark)).not.toContain("open");
    expect(after.at(-1)?.mark).toBe("fading");
    const fadeSteps = new Set(after.map((frame) => frame.shadow));
    expect(fadeSteps.size).toBeGreaterThan(2);
  });

  test("Send rides the composer's right edge while a thread docks", async ({
    page,
  }) => {
    await openDesign(page);
    await page.evaluate(() => {
      const start = document.startViewTransition.bind(document);
      document.startViewTransition = ((update: () => void) => {
        document.startViewTransition = start;
        const html = document.documentElement;
        const card = document.querySelector<HTMLElement>(
          '[data-pane-card="main"] [data-composer-card]'
        );
        const send = card?.querySelector<HTMLElement>(".layout-end");
        const grouped =
          card !== null &&
          card !== undefined &&
          getComputedStyle(card).viewTransitionName !== "none";
        if (grouped) {
          card.style.viewTransitionName = "composer-probe";
        }
        send?.style.setProperty("view-transition-name", "send-probe");
        const transition = start(update);
        transition.finished.finally(() => {
          card?.style.removeProperty("view-transition-name");
          send?.style.removeProperty("view-transition-name");
        });
        transition.ready.then(() => {
          const style = (pseudo: string) => getComputedStyle(html, pseudo);
          const x = (pseudo: string) =>
            new DOMMatrix(style(pseudo).transform).e;
          const width = (pseudo: string) =>
            Number.parseFloat(style(pseudo).width);
          const main = "::view-transition-group(pane-main)";
          const composer = "::view-transition-group(composer-probe)";
          const sent = "::view-transition-group(send-probe)";
          const animations = document
            .getAnimations()
            .filter((animation) =>
              (
                animation.effect as KeyframeEffect | null
              )?.pseudoElement?.startsWith("::view-transition")
            );
          const duration = Number(
            animations
              .find(
                (animation) =>
                  (animation.effect as KeyframeEffect).pseudoElement === main
              )
              ?.effect?.getTiming().duration ?? 0
          );
          const gaps: number[] = [];
          for (let step = 0; step <= 50; step++) {
            for (const animation of animations) {
              animation.pause();
              animation.currentTime = (duration * step) / 50;
            }
            const parent = grouped ? x(main) + x(composer) : x(main);
            const edge = grouped
              ? parent + width(composer)
              : (card?.getBoundingClientRect().right ?? 0);
            gaps.push(edge - (parent + x(sent) + width(sent)));
          }
          const final =
            (card?.getBoundingClientRect().right ?? 0) -
            (send?.getBoundingClientRect().right ?? 0);
          html.dataset.sendFrames = JSON.stringify({ final, gaps });
          transition.skipTransition();
        });
        return transition;
      }) as typeof document.startViewTransition;
    });
    await message(mainCard(page), "Northwind signed page is live")
      .getByRole("link", { name: "3 replies" })
      .click();
    const sampled = page.locator("html[data-send-frames]");
    await expect(sampled).toHaveCount(1);
    const { final, gaps } = JSON.parse(
      (await sampled.getAttribute("data-send-frames")) ?? "{}"
    ) as { final: number; gaps: number[] };
    await test.info().attach("send-gaps", {
      body: JSON.stringify({ final, gaps }),
      contentType: "application/json",
    });
    expect(gaps).toHaveLength(51);
    for (const [index, gap] of gaps.entries()) {
      expect(Math.abs(gap - final), `frame ${index}`).toBeLessThan(2);
    }
  });

  test("every plane springs open and closed on its final layout as one seam, frame by frame", async ({
    page,
  }) => {
    await openDesign(page);
    const closeButton = (scope: Locator) =>
      scope.getByRole("button", { name: "Close pane" });
    const flows = [
      {
        name: "thread open",
        act: () =>
          message(mainCard(page), "Northwind signed page is live")
            .getByRole("link", { name: "3 replies" })
            .click(),
      },
      {
        name: "thread close",
        closing: true,
        seam: true,
        act: () => closeButton(threadPane(page)).click(),
      },
      {
        name: "split open",
        act: () => sidebarLink(page, "eng").click({ modifiers: ["Alt"] }),
      },
      {
        name: "split close",
        closing: true,
        act: () => closeButton(pane(page, "eng")).click(),
      },
      {
        name: "sidebar close",
        closing: true,
        act: () => sidebarToggle(page).click(),
      },
      { name: "sidebar open", act: () => sidebarToggle(page).click() },
      {
        name: "split open again",
        act: () => sidebarLink(page, "eng").click({ modifiers: ["Alt"] }),
      },
      {
        name: "thread open beside a split",
        act: () =>
          message(mainCard(page), "Northwind signed page is live")
            .getByRole("link", { name: "3 replies" })
            .click(),
      },
      {
        name: "thread close beside a split",
        closing: true,
        seam: true,
        act: () => closeButton(threadPane(page)).click(),
      },
    ];
    for (const { name, act, closing = false, seam = false } of flows) {
      const motion = await planeFrames(page, act);
      const { maxStep, movingMs, travel } = edgeSteps(motion);
      await test.info().attach(name, {
        body: JSON.stringify({ maxStep, movingMs, travel, ...motion }),
        contentType: "application/json",
      });
      const moving = motion.frames.slice(0, -1);
      const gaps = moving.map((frame) => (frame.leaving?.x ?? 0) - frame.right);
      console.log(
        `${name}: ${Math.round(travel)}px, largest step ${(maxStep * 100).toFixed(1)}%, moving ${Math.round(movingMs)}ms, old content ${motion.frames[1]?.old} on frame 1, leaving on top ${motion.leavingOnTop}`
      );
      const duration = closing ? 240 : 300;
      expect(travel, `${name} travel`).toBeGreaterThan(100);
      expect.soft(motion.duration, `${name} duration`).toBe(duration);
      expect.soft(maxStep, `${name} largest step`).toBeLessThanOrEqual(0.18);
      expect
        .soft(movingMs, `${name} settled before the end`)
        .toBeLessThanOrEqual(duration - 40);
      expect
        .soft(
          Math.max(...motion.frames.map((frame) => frame.old)),
          `${name} old content`
        )
        .toBe(0);
      if (closing) {
        expect
          .soft(movingMs, `${name} visibly moving`)
          .toBeGreaterThanOrEqual(150);
      }
      if (motion.leavingOnTop !== null) {
        expect.soft(motion.leavingOnTop, `${name} leaving on top`).toBe(true);
        expect
          .soft(
            Math.min(...moving.map((frame) => frame.leaving?.opacity ?? 0)),
            `${name} leaving pane visible`
          )
          .toBeGreaterThan(0);
      }
      if (seam) {
        expect
          .soft(
            Math.min(...moving.map((frame) => frame.leaving?.opacity ?? 0)),
            `${name} leaving pane solid`
          )
          .toBe(1);
        expect.soft(Math.min(...gaps), `${name} seam`).toBeGreaterThan(-1);
        expect.soft(Math.max(...gaps), `${name} seam`).toBeLessThan(24);
      }
    }
  });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`the main card never dims or flashes while a plane moves, ${colorScheme}`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await page.addInitScript((scheme) => {
        localStorage.setItem("theme", scheme);
      }, colorScheme);
      await openDesign(page);
      const todoRow = page
        .locator('[data-design="todo-row"]')
        .filter({ hasText: "Invoice layout v3" });
      const flows = [
        {
          name: "thread open",
          act: () =>
            message(mainCard(page), "Northwind signed page is live")
              .getByRole("link", { name: "3 replies" })
              .click(),
        },
        {
          name: "thread close",
          act: () =>
            threadPane(page)
              .getByRole("button", { name: "Close pane" })
              .click(),
        },
        {
          name: "sidebar close",
          act: () => sidebarToggle(page).click(),
        },
        { name: "sidebar open", act: () => sidebarToggle(page).click() },
        {
          name: "todo open",
          before: async () => {
            await page.getByRole("link", { name: "Q4 launch tracker" }).click();
            await expect(todoRow).toBeVisible();
            await page.mouse.move(1300, 880);
            await pause(page);
          },
          act: () =>
            todoRow
              .locator('[data-design="todo-title"] button[data-cell]')
              .click(),
        },
        {
          name: "todo close",
          act: () =>
            page
              .locator("[data-pane-docked]")
              .getByRole("button", { name: "Close pane" })
              .click(),
        },
      ];
      for (const { name, act, before } of flows) {
        await before?.();
        const lumas = await cardLuma(page, act);
        const floor = Math.min(lumas[0] ?? 0, lumas.at(-1) ?? 0);
        const dip = floor - Math.min(...lumas);
        console.log(
          `${colorScheme} ${name}: endpoints ${lumas[0]?.toFixed(1)} → ${lumas.at(-1)?.toFixed(1)}, deepest dip ${dip.toFixed(2)}/255`
        );
        await test.info().attach(`${colorScheme} ${name}`, {
          body: JSON.stringify(lumas),
          contentType: "application/json",
        });
        expect
          .soft(dip, `${colorScheme} ${name} dip`)
          .toBeLessThanOrEqual(2.55);
        await pause(page);
      }
    });
  }

  test("a thread opened and closed from the keyboard changes in one frame", async ({
    page,
  }) => {
    await openDesign(page);
    const opened = await layoutMotion(page, async () => {
      await message(mainCard(page), "Northwind signed page is live")
        .getByRole("link", { name: "3 replies" })
        .focus();
      await page.keyboard.press("Enter");
    });
    expect(opened).toEqual([]);
    await expect(threadPane(page)).toContainText(LOOKS_GOOD);
    const closed = await layoutMotion(page, async () => {
      await threadPane(page)
        .getByRole("button", { name: "Close pane" })
        .focus();
      await page.keyboard.press("Enter");
    });
    expect(closed).toEqual([]);
    await expect(panes(page)).toHaveCount(0);
  });
});

test("new panes always open as a new column on the right", async ({ page }) => {
  await openDesign(page);
  const mainUrl = page.url();

  await altOpen(page, "eng");
  expect(await titles(page)).toEqual(["eng"]);
  expect(page.url()).toBe(mainUrl);

  /* Dropped over the right half of the last pane, it lands on the far right. */
  const eng = await pane(page, "eng").boundingBox();
  await startDrag(page, await center(sidebarLink(page, "general")), {
    x: (eng?.x ?? 0) + (eng?.width ?? 0) - 30,
    y: (eng?.y ?? 0) + (eng?.height ?? 0) / 2,
  });
  await expect(dropZone(page)).toHaveAttribute("data-pane-drop-zone", "column");
  const edge = await zoneBox(page);
  expect(edge.x).toBeGreaterThan(eng?.x ?? 0);
  expect(
    Math.abs(edge.x + edge.width - (await right(pane(page, "eng"))))
  ).toBeLessThan(2);
  await page.screenshot({ path: test.info().outputPath("drag-edge.png") });
  await finishDrag(page);
  expect(await titles(page)).toEqual(["eng", "general"]);
  expect(page.url()).toBe(mainUrl);
  await landsOn(edge, pane(page, "general"));

  /* With the sidebar open at 1440px a third column would squeeze every card below its minimum. */
  await startDrag(
    page,
    await center(sidebarLink(page, "leadership")),
    await center(mainCard(page))
  );
  await expect(page.locator("[data-pane-drag-chip]")).toContainText("no room");
  await expect(dropZone(page)).toHaveCount(0);
  await finishDrag(page);
  expect(await titles(page)).toEqual(["eng", "general"]);

  /* Hiding the sidebar makes room, and the tab menu opens on the right too. */
  await toggleSidebar(page, "collapsed");
  await page
    .getByRole("navigation", { name: "Open tabs" })
    .locator("[data-tab-id]")
    .filter({ hasText: "design" })
    .click({ button: "right" });
  await pause(page, 400);
  await page.getByRole("menuitem", { name: "Open in a new pane" }).click();
  await expect(panes(page)).toHaveCount(3);
  expect(await titles(page)).toEqual(["eng", "general", "design"]);
  const viewport = page.viewportSize()?.width ?? 0;
  expect(await right(pane(page, "design"))).toBeLessThanOrEqual(viewport);
  await pause(page);

  /* The sidebar coming back shows one pane at a time instead of clipping.
     The new pane's composer took focus and owns ⌘B for bold, so leave it first. */
  await pane(page, "design").locator("[data-pane-title]").click();
  await toggleSidebar(page, "expanded");
  await expect(page.locator("[data-pane-switcher]")).toBeVisible();
  for (const name of ["eng", "general", "design"]) {
    expect(await right(pane(page, name))).toBeLessThanOrEqual(viewport);
  }
  await pause(page);

  /* At the limit a drag explains itself and drops nothing. */
  await startDrag(
    page,
    await center(sidebarLink(page, "leadership")),
    await center(page.locator("[data-pane-grid]"))
  );
  await expect(page.locator("[data-pane-drag-chip]")).toContainText(
    "3 panes max"
  );
  await expect(dropZone(page)).toHaveCount(0);
  await finishDrag(page);
  await expect(panes(page)).toHaveCount(3);
  expect(page.url()).toBe(mainUrl);
});

test("dragging a pane header moves it with an insertion line", async ({
  page,
}) => {
  await openDesign(page);
  await altOpen(page, "eng");
  await altOpen(page, "general");

  /* Left half of eng: general moves between main and eng. */
  const eng = await pane(page, "eng").boundingBox();
  await startDrag(page, await center(header(page, "general")), {
    x: (eng?.x ?? 0) + 40,
    y: (eng?.y ?? 0) + (eng?.height ?? 0) / 2,
  });
  const seam = await zoneBox(page);
  await expect(page.locator("[data-pane-lifted]")).toHaveCount(1);
  await page.screenshot({ path: test.info().outputPath("drag-between.png") });
  await finishDrag(page);
  expect(await titles(page)).toEqual(["general", "eng"]);
  await landsOn(seam, pane(page, "general"));

  /* Escape mid-drag puts everything back. */
  await startDrag(
    page,
    await center(header(page, "eng")),
    await center(mainCard(page))
  );
  await expect(dropZone(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dropZone(page)).toHaveCount(0);
  await page.mouse.up();
  expect(await titles(page)).toEqual(["general", "eng"]);
  await pause(page);

  /* The top edge of a pane stacks into its column. */
  const general = await pane(page, "general").boundingBox();
  await startDrag(page, await center(header(page, "eng")), {
    x: (general?.x ?? 0) + (general?.width ?? 0) / 2,
    y: (general?.y ?? 0) + 60,
  });
  const stack = await zoneBox(page);
  expect(Math.abs(stack.y - (general?.y ?? 0))).toBeLessThan(2);
  expect(stack.height).toBeLessThan((general?.height ?? 0) * 0.6);
  await page.screenshot({ path: test.info().outputPath("drag-stack.png") });
  await finishDrag(page);
  const columns = await page
    .locator("[data-pane-column]")
    .evaluateAll((list) =>
      list.map(
        (column) => column.querySelectorAll("[data-pane-surface]").length
      )
    );
  expect(columns).toEqual([0, 2]);
  const top = await pane(page, "eng").boundingBox();
  const bottom = await pane(page, "general").boundingBox();
  expect(top?.y ?? 0).toBeLessThan(bottom?.y ?? 0);

  /* The main view is a target too: its top quarter stacks a pane above it. */
  const main = await mainCard(page).boundingBox();
  await startDrag(page, await center(header(page, "eng")), {
    x: (main?.x ?? 0) + (main?.width ?? 0) / 2,
    y: (main?.y ?? 0) + 40,
  });
  const above = await zoneBox(page);
  expect(Math.abs(above.y - (main?.y ?? 0))).toBeLessThan(2);
  expect(above.height).toBeLessThan((main?.height ?? 0) * 0.6);
  await finishDrag(page);
  const engBox = await pane(page, "eng").boundingBox();
  const mainBox = await mainCard(page).boundingBox();
  expect(engBox?.y ?? 0).toBeLessThan(mainBox?.y ?? 0);
  expect(Math.abs((engBox?.x ?? 0) - (mainBox?.x ?? 0))).toBeLessThan(2);

  /* Its left half opens a column left of it; the main view never moves. */
  const mainNow = await mainCard(page).boundingBox();
  await startDrag(page, await center(header(page, "general")), {
    x: (mainNow?.x ?? 0) + 40,
    y: (mainNow?.y ?? 0) + (mainNow?.height ?? 0) / 2,
  });
  const left = await zoneBox(page);
  expect(Math.abs(left.x - (mainNow?.x ?? 0))).toBeLessThan(2);
  await finishDrag(page);
  await landsOn(left, pane(page, "general"));
  const generalBox = await pane(page, "general").boundingBox();
  const mainAfter = await mainCard(page).boundingBox();
  expect((generalBox?.x ?? 0) + (generalBox?.width ?? 0)).toBeLessThanOrEqual(
    (mainAfter?.x ?? 0) + 1
  );
  await expect(mainCard(page)).toContainText("Message #design");

  /* Up on the tabs, a pane leaves the grid as a tab of its own. */
  const strip = page.getByRole("navigation", { name: "Open tabs" });
  await startDrag(
    page,
    await center(header(page, "general")),
    await center(strip)
  );
  await expect(dropZone(page)).toHaveAttribute("data-pane-drop-zone", "tab");
  await finishDrag(page);
  await expect(pane(page, "general")).toHaveCount(0);
  await expect(
    strip.locator("[data-tab-id]").filter({ hasText: "general" })
  ).toBeVisible();
  await expect(mainCard(page)).toContainText("Message #general");
});

test("a sidebar link dropped on the tabs opens in a new focused tab", async ({
  page,
}) => {
  await openDesign(page);
  await altOpen(page, "eng");
  const strip = page.getByRole("navigation", { name: "Open tabs" });
  const tabs = strip.locator("[data-tab-id]");
  const before = await tabs.count();
  const newTab = strip.locator("[data-tab-new]");
  const tabWidth = (await tabs.last().boundingBox())?.width ?? 0;

  await startDrag(
    page,
    await center(sidebarLink(page, "general")),
    await center(strip)
  );
  await expect(dropZone(page)).toHaveAttribute("data-pane-drop-zone", "tab");
  await expect(dropZone(page)).toContainText("general");
  await expect(page.locator("[data-pane-drag-chip]")).toHaveCount(0);
  await pause(page, 400);
  const zone = await zoneBox(page);
  expect(Math.abs(zone.width - tabWidth), "a full tab's width").toBeLessThan(1);
  const plusDuring = await newTab.boundingBox();
  expect(plusDuring?.x ?? 0, "the + moves past it").toBeGreaterThan(
    zone.x + zone.width
  );
  await page.screenshot({ path: test.info().outputPath("drag-tab.png") });
  await finishDrag(page);

  await expect(tabs).toHaveCount(before + 1);
  await landsOn(zone, tabs.last());
  expect((await newTab.boundingBox())?.x).toBeCloseTo(plusDuring?.x ?? 0, 0);
  await expect(tabs.last()).toContainText("general");
  await expect(tabs.last().locator('[aria-current="page"]')).toBeVisible();
  await expect(mainCard(page)).toContainText("Message #general");
  await expect(panes(page)).toHaveCount(0);
  await pause(page, 1200);
});

test("a conversation view dropped on the tabs opens in a new tab", async ({
  page,
}) => {
  await openDesign(page);
  const strip = page.getByRole("navigation", { name: "Open tabs" });
  const tabs = strip.locator("[data-tab-id]");
  const files = mainCard(page)
    .getByRole("navigation", { name: "Conversation tabs" })
    .getByRole("link", { name: "Files", exact: true });

  await startDrag(page, await center(files), await center(strip));
  await expect(dropZone(page)).toHaveAttribute("data-pane-drop-zone", "tab");
  await finishDrag(page);

  const design = tabs.filter({ hasText: "design", hasNotText: "Files" });
  const designFiles = tabs.filter({ hasText: "design · Files" });
  await expect(designFiles).toHaveCount(1);
  await expect(design).toHaveCount(1);
  await expect(designFiles.locator('[aria-current="page"]')).toBeVisible();
  await expect(page).toHaveURL(FILES_PANEL);
  await page.screenshot({ path: test.info().outputPath("view-tab.png") });

  await design.locator("[data-tab-link]").click();
  await expect(page).not.toHaveURL(ANY_PANEL);
  await expect(mainCard(page)).toContainText("Message #design");
  await expect(designFiles).toHaveCount(1);
  await expect(design.locator('[aria-current="page"]')).toBeVisible();
});

test("each pane navigates on its own history", async ({ page }) => {
  await openDesign(page);
  const mainUrl = page.url();
  await altOpen(page, "eng");
  const eng = pane(page, "eng");

  await eng.locator("[data-tab-switcher]").click();
  await page.getByRole("menuitemcheckbox", { name: "Files" }).click();
  await expect(eng.getByRole("heading", { name: "All files" })).toBeVisible();
  await pause(page);
  expect(page.url()).toBe(mainUrl);

  await eng.getByRole("button", { name: "Back" }).click();
  await expect(eng.getByRole("heading", { name: "All files" })).toHaveCount(0);
  await expect(eng.getByRole("button", { name: "Forward" })).toBeEnabled();
  await pause(page);
  expect(page.url()).toBe(mainUrl);
  await expect(mainCard(page)).toContainText("Message #design");
});

test("panes zoom, resize, close and come back after a reload", async ({
  page,
}) => {
  await openDesign(page);
  await altOpen(page, "eng");
  await altOpen(page, "general");

  await pane(page, "eng").locator("[data-pane-title]").click();
  await page.keyboard.press("ControlOrMeta+Shift+Enter");
  const switcher = page.locator("[data-pane-switcher]");
  await expect(switcher).toBeVisible();
  await expect(pane(page, "general")).toBeHidden();
  await expect(mainCard(page)).toBeHidden();
  await pause(page, 900);
  await switcher.getByRole("button", { name: "Restore layout" }).click();
  await expect(switcher).toBeHidden();
  await expect(pane(page, "general")).toBeVisible();
  await pause(page);

  const before = (await pane(page, "general").boundingBox())?.width ?? 0;
  const resizer = page.locator("[data-pane-resizer]").last();
  await resizer.hover();
  await pause(page, 300);
  const handle = await center(resizer);
  const nub = resizer.locator("span").last();
  await expect(nub).toHaveCSS("opacity", "1");
  await page.mouse.move(handle.x, handle.y - 150);
  await expect
    .poll(async () => Math.round((await center(nub)).y))
    .toBe(Math.round(handle.y - 150));
  await startDrag(page, handle, { x: handle.x - 120, y: handle.y });
  await finishDrag(page);
  const after = (await pane(page, "general").boundingBox())?.width ?? 0;
  /* eng gives up width until it reaches its 280px floor, then the drag stops. */
  expect(after - before).toBeGreaterThan(40);
  const floor = (await pane(page, "eng").boundingBox())?.width ?? 0;
  expect(Math.abs(floor - 280)).toBeLessThan(2);

  await page.reload();
  await expect(pane(page, "general")).toBeVisible({ timeout: 30_000 });
  expect(await titles(page)).toEqual(["eng", "general"]);
  const restored = (await pane(page, "general").boundingBox())?.width ?? 0;
  expect(Math.abs(restored - after)).toBeLessThan(4);
  await pause(page);

  await pane(page, "eng").getByRole("button", { name: "Close pane" }).click();
  await expect(panes(page)).toHaveCount(1);
  expect(await titles(page)).toEqual(["general"]);
  await pause(page);
});

test("narrow windows show one pane behind a switcher", async ({ page }) => {
  await openDesign(page);
  await altOpen(page, "eng");
  await page.setViewportSize({ width: 1100, height: 900 });
  const switcher = page.locator("[data-pane-switcher]");
  await expect(switcher).toBeVisible();
  await expect(pane(page, "eng")).toBeVisible();
  await expect(mainCard(page)).toBeHidden();
  await pause(page);
  await switcher.getByRole("button", { name: "Panes" }).click();
  await page.getByRole("menuitemcheckbox", { name: "design" }).click();
  await expect(mainCard(page)).toBeVisible();
  await expect(pane(page, "eng")).toBeHidden();
  await pause(page);
});

const THREAD_URL = /thread=/;
const LOOKS_GOOD =
  "Looks good. I'll wire the metrics into the dashboard today.";

const openThread = async (page: Page, scope: Locator) => {
  await message(scope, "Northwind signed page is live")
    .getByRole("link", { name: "3 replies" })
    .click();
  await expect(panes(page)).toHaveCount(1);
  await expect(threadPane(page)).toContainText(LOOKS_GOOD);
  await pause(page);
};

test("threads open in one pane on the right that the next thread reuses", async ({
  page,
}) => {
  await openDesign(page);
  await openThread(page, mainCard(page));
  await expect(page).not.toHaveURL(THREAD_URL);
  await expect(mainCard(page)).toContainText("Message #design");
  await expect(mainCard(page).getByRole("complementary")).toHaveCount(0);
  const northwind = message(mainCard(page), "Northwind signed page is live");
  const openRoots = mainCard(page).locator("[data-thread-open]");
  await expect(northwind).toHaveAttribute("data-thread-open");
  await expect(openRoots).toHaveCount(1);

  const notes = message(mainCard(page), "Call notes attached");
  await notes.hover();
  await notes.getByRole("link", { name: "Reply to thread" }).click();
  await expect(panes(page)).toHaveCount(1);
  await expect(threadPane(page)).not.toContainText(LOOKS_GOOD);
  await expect(notes).toHaveAttribute("data-thread-open");
  await expect(openRoots).toHaveCount(1);
  await pause(page);

  await threadPane(page).getByRole("button", { name: "Close pane" }).click();
  await expect(panes(page)).toHaveCount(0);
  await expect(openRoots).toHaveCount(0);
  await pause(page, 1500);
});

test("a thread opens beside the channel it came from and stays where it is dragged", async ({
  page,
}) => {
  await openDesign(page);
  await altOpen(page, "eng");
  const eng = pane(page, "eng");
  const thread = panes(page).filter({ has: threadPane(page) });

  await message(mainCard(page), "Northwind signed page is live")
    .getByRole("link", { name: "3 replies" })
    .click();
  await expect(threadPane(page)).toContainText(LOOKS_GOOD);
  await pause(page);
  expect(await right(thread)).toBeLessThanOrEqual(
    ((await eng.boundingBox())?.x ?? 0) + 1
  );
  const headerBox = (card: Locator) =>
    card.locator("[data-pane-drag]").first().boundingBox();
  const threadHeader = await headerBox(thread);
  const channelHeader = await headerBox(mainCard(page));
  expect(threadHeader?.height).toBe(channelHeader?.height);
  expect(threadHeader?.y).toBe(channelHeader?.y);
  for (const card of [thread, mainCard(page)]) {
    const top = (await card.boundingBox())?.y ?? 0;
    const bar = await headerBox(card);
    const back = await center(card.getByRole("button", { name: "Back" }));
    const rule = (bar?.y ?? 0) + (bar?.height ?? 0);
    expect(Math.abs(back.y - top - (rule - back.y))).toBeLessThan(1.5);
  }
  const titleGap = await threadPane(page)
    .locator("[data-pane-title]")
    .evaluate((title) => {
      const range = document.createRange();
      range.selectNodeContents(title);
      const word = range.getBoundingClientRect();
      const inWord = title.nextElementSibling?.firstChild;
      if (!inWord) {
        return -1;
      }
      range.selectNodeContents(inWord);
      return range.getBoundingClientRect().left - word.right;
    });
  expect(titleGap).toBeGreaterThanOrEqual(5.5);
  await page.screenshot({ path: test.info().outputPath("thread-beside.png") });

  const engBox = await eng.boundingBox();
  await startDrag(page, await center(thread.locator("[data-pane-drag]")), {
    x: (engBox?.x ?? 0) + (engBox?.width ?? 0) - 30,
    y: (engBox?.y ?? 0) + (engBox?.height ?? 0) / 2,
  });
  await finishDrag(page);
  expect(await right(eng)).toBeLessThanOrEqual(
    ((await thread.boundingBox())?.x ?? 0) + 1
  );

  const notes = message(mainCard(page), "Call notes attached");
  await notes.hover();
  await notes.getByRole("link", { name: "Reply to thread" }).click();
  await expect(threadPane(page)).not.toContainText(LOOKS_GOOD);
  await pause(page);
  expect(await right(eng)).toBeLessThanOrEqual(
    ((await thread.boundingBox())?.x ?? 0) + 1
  );
  await page.screenshot({ path: test.info().outputPath("thread-pinned.png") });
});

const notificationsList = (page: Page) =>
  chatSidebar(page).getByRole("navigation", {
    name: "Notifications",
    exact: true,
  });

const openNotifications = async (page: Page) => {
  await openChat(page);
  await page
    .getByRole("navigation", { name: "Apps" })
    .getByRole("link", { name: NOTIFICATIONS_TILE })
    .click();
  await chatSidebar(page).getByRole("button", { name: "Show unread" }).click();
  await page.getByRole("menuitem", { name: "All conversations" }).click();
  await expect(notificationsList(page)).toBeVisible();
  await pause(page);
};

test("a thread from a Notifications conversation opens beside it", async ({
  page,
}) => {
  await openNotifications(page);
  await notificationsList(page).getByRole("link", { name: DESIGN_ROW }).click();
  const main = mainCard(page);
  await expect(main).toContainText("Northwind signed page is live");
  await pause(page);
  await openThread(page, main);
  await expect(main).toContainText("Northwind signed page is live");
  await expect(notificationsList(page)).toBeVisible();
  await expect(page).not.toHaveURL(THREAD_URL);
  await page.screenshot({
    path: test.info().outputPath("notifications-thread.png"),
  });
  await pause(page, 1500);
});

test("a background tab dragged into the grid moves there under one header", async ({
  page,
}) => {
  await openDesign(page);
  await sidebarLink(page, "eng").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Open in new tab" }).click();
  await expect(mainCard(page)).toContainText("Message #eng");
  const tab = (name: string) =>
    page
      .locator("[data-tab-id]")
      .filter({ has: page.getByText(name, { exact: true }) });
  await tab("design").locator("[data-tab-link]").click();
  await expect(mainCard(page)).toContainText("Message #design");
  await pause(page);

  await startDrag(page, await center(tab("eng")), await center(mainCard(page)));
  await finishDrag(page);
  expect(await titles(page)).toEqual(["eng"]);
  await expect(tab("eng")).toHaveCount(0);
  await expect(tab("design")).toHaveCount(1);

  /* The conversation's own bar is the pane header: one title row, pane controls on it. */
  const card = pane(page, "eng");
  await expect(card.locator("[data-pane-title]")).toHaveCount(1);
  await expect(card.locator("[data-pane-drag]")).toHaveCount(1);
  await expect(
    card.locator("[data-pane-drag]").getByRole("button", { name: "Close pane" })
  ).toBeVisible();
  await pause(page, 1500);
});

test("a tab dragged into a New tab moves there and leaves the strip", async ({
  page,
}) => {
  await openDesign(page);
  await page.locator("[data-tab-new]").click();
  const tab = (name: string) =>
    page
      .locator("[data-tab-id]")
      .filter({ has: page.getByText(name, { exact: true }) });
  await expect(tab("New tab")).toHaveCount(1);
  await pause(page);

  await startDrag(
    page,
    await center(tab("design")),
    await center(mainCard(page))
  );
  await finishDrag(page);
  expect(await titles(page)).toEqual(["design"]);
  await expect(tab("design")).toHaveCount(0);
  await expect(tab("New tab")).toHaveCount(1);
  await pause(page, 1500);
});

test("a conversation tab dragged into the grid opens beside it", async ({
  page,
}) => {
  await openDesign(page);
  const mainUrl = page.url();
  const messages = mainCard(page)
    .getByRole("navigation", { name: "Conversation tabs" })
    .getByRole("link", { name: "Messages", exact: true });
  await startDrag(page, await center(messages), {
    x: (await right(mainCard(page))) - 30,
    y: (await center(mainCard(page))).y,
  });
  await finishDrag(page);
  expect(await titles(page)).toEqual(["design"]);
  await expect(pane(page, "design")).toContainText("Message #design");
  expect(page.url()).toBe(mainUrl);
  await expect(mainCard(page)).toContainText("Message #design");
  await pause(page, 1500);
});

test("panes belong to their tab and right-click opens a tab or a pane", async ({
  page,
}) => {
  await openDesign(page);
  await sidebarLink(page, "eng").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Open in new pane" }).click();
  await expect(pane(page, "eng")).toBeVisible();
  await pause(page);

  await sidebarLink(page, "general").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Open in new tab" }).click();
  await expect(mainCard(page)).toContainText("Message #general");
  await expect(panes(page)).toHaveCount(0);
  await pause(page);

  await page
    .locator("[data-tab-id]")
    .filter({ hasText: "design" })
    .locator("[data-tab-link]")
    .click();
  await expect(mainCard(page)).toContainText("Message #design");
  expect(await titles(page)).toEqual(["eng"]);
  await pause(page, 1500);
});

test("a channel card folds its tab row into a slim header switcher", async ({
  page,
}) => {
  await openDesign(page);
  await sidebarLink(page, "eng").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Open in new pane" }).click();
  const eng = pane(page, "eng");
  await expect(eng).toBeVisible();
  for (const card of [eng, mainCard(page)]) {
    await expect(
      card.getByRole("navigation", { name: "Conversation tabs" })
    ).toHaveCount(0);
    await expect(card.locator("[data-tab-switcher]")).toHaveText("Messages");
    expect((await card.locator("header").first().boundingBox())?.height).toBe(
      44
    );
  }
  await page.screenshot({ path: test.info().outputPath("slim-header.png") });

  const switcher = eng.locator("[data-tab-switcher]");
  await switcher.click();
  await expect(
    page.getByRole("menuitemcheckbox", { name: "Messages" })
  ).toHaveAttribute("aria-checked", "true");
  await page.screenshot({
    animations: "disabled",
    path: test.info().outputPath("slim-header-menu.png"),
  });
  await page.getByRole("menuitemcheckbox", { name: "Files" }).click();
  await expect(switcher).toHaveText("Files");
  await expect(mainCard(page).locator("[data-tab-switcher]")).toHaveText(
    "Messages"
  );
  await pause(page, 1500);
});

test("the Notifications list widens with the sidebar divider, which remembers its width", async ({
  page,
}) => {
  await openNotifications(page);
  const list = notificationsList(page);
  const before = (await list.boundingBox())?.width ?? 0;
  const divider = page.getByRole("separator", { name: "Resize sidebar" });
  const handle = await center(divider);
  await startDrag(page, handle, { x: handle.x + 120, y: handle.y });
  await finishDrag(page);
  const after = (await list.boundingBox())?.width ?? 0;
  expect(after - before).toBeGreaterThan(100);

  await page.reload();
  await expect(list).toBeVisible({ timeout: 30_000 });
  const restored = (await list.boundingBox())?.width ?? 0;
  expect(Math.abs(restored - after)).toBeLessThan(4);
});

test("split right and split down open the same place beside or under a pane", async ({
  page,
}) => {
  await openDesign(page);
  await altOpen(page, "eng");
  const split = async (side: string) => {
    await pane(page, "eng")
      .getByRole("button", { name: "Pane actions" })
      .click();
    await page.getByRole("menuitem", { name: side }).click();
  };
  await split("Split down");
  await expect(panes(page)).toHaveCount(2);
  const [top, bottom] = await panes(page).all();
  const topBox = await top?.boundingBox();
  const bottomBox = await bottom?.boundingBox();
  expect(topBox?.y ?? 0).toBeLessThan(bottomBox?.y ?? 0);
  expect(Math.abs((topBox?.x ?? 0) - (bottomBox?.x ?? 0))).toBeLessThan(2);
  expect(await titles(page)).toEqual(["eng", "eng"]);
  const actionsGap = await top
    ?.getByRole("button", { name: "Pane actions" })
    .evaluate((button) => {
      const controls = button.parentElement;
      let before = controls?.previousElementSibling;
      while (before && before.getBoundingClientRect().width === 0) {
        before = before.previousElementSibling;
      }
      return (
        (controls?.getBoundingClientRect().left ?? 0) -
        (before?.getBoundingClientRect().right ?? 0)
      );
    });
  expect(actionsGap ?? 0).toBeLessThan(16);
  await page.screenshot({ path: test.info().outputPath("split-down.png") });
  await pause(page);

  await page
    .getByRole("navigation", { name: "Open tabs" })
    .locator("[data-tab-id]")
    .filter({ hasText: "design" })
    .click({ button: "right" });
  await page.getByRole("menuitem", { name: "Split right" }).click();
  await expect(panes(page)).toHaveCount(3);
  const main = await mainCard(page).boundingBox();
  const copy = await pane(page, "design").boundingBox();
  expect(
    Math.abs((copy?.x ?? 0) - ((main?.x ?? 0) + (main?.width ?? 0)))
  ).toBeLessThan(10);
  await pause(page);
});

test("every pane card clips with four equal corners", async ({ page }) => {
  await openDesign(page);
  await altOpen(page, "eng");
  await expect(pane(page, "eng")).toBeVisible();
  const corners = await page
    .locator("[data-pane-card] > *")
    .evaluateAll((cards) =>
      cards.map((card) => {
        const style = getComputedStyle(card);
        return new Set([
          style.borderTopLeftRadius,
          style.borderTopRightRadius,
          style.borderBottomRightRadius,
          style.borderBottomLeftRadius,
        ]).size;
      })
    );
  expect(corners.length).toBeGreaterThan(1);
  expect(corners.every((distinct) => distinct === 1)).toBe(true);
});

test("only a split dims the whole of each card that is not focused", async ({
  page,
}) => {
  const rest = (card: Locator) =>
    card.evaluate((element) => {
      const style = getComputedStyle(element, "::after");
      if (style.content === "none") {
        return "none";
      }
      const { width, height } = element.getBoundingClientRect();
      const covers =
        Math.abs(Number.parseFloat(style.width) - width) < 1 &&
        Math.abs(Number.parseFloat(style.height) - height) < 1 &&
        style.pointerEvents === "none";
      return covers ? style.opacity : "partial";
    });
  const outlined = (card: Locator) =>
    card.evaluate((element) => {
      const tone = (color: string) => {
        const probe = document.createElement("span");
        probe.style.color = color;
        element.append(probe);
        const resolved = getComputedStyle(probe).color;
        probe.remove();
        return resolved;
      };
      return tone("var(--pane-edge)") === tone("var(--color-pane-focused)");
    });
  const engCard = page
    .locator("[data-pane-card]")
    .filter({ has: pane(page, "eng") });
  await openDesign(page);
  expect(await rest(mainCard(page))).toBe("none");

  await altOpen(page, "eng");
  await expect(engCard).toHaveAttribute("data-focused", "");
  await expect.poll(() => rest(mainCard(page))).toBe("1");
  await expect(page.locator("html[data-layout-motion]")).toHaveCount(0);
  expect(await rest(engCard)).toBe("0");
  expect(await outlined(engCard)).toBe(true);
  expect(await outlined(mainCard(page))).toBe(false);

  await mainCard(page).click({ position: { x: 200, y: 200 } });
  await expect(mainCard(page)).toHaveAttribute("data-focused", "");
  await expect.poll(() => rest(engCard)).toBe("1");
  expect(await rest(mainCard(page))).toBe("0");
  expect(await outlined(mainCard(page))).toBe(true);
  expect(await outlined(engCard)).toBe(false);

  await pane(page, "eng").getByRole("button", { name: "Close pane" }).click();
  await expect(panes(page)).toHaveCount(0);
  expect(await rest(mainCard(page))).toBe("none");
});

test("the main card wears the pane header and closing it hands main to the next pane", async ({
  page,
}) => {
  await openDesign(page);
  await expect(
    mainCard(page).getByRole("button", { name: "Back" })
  ).toHaveCount(0);
  await altOpen(page, "eng");
  const main = mainCard(page);
  for (const name of ["Back", "Forward", "Pane actions", "Close pane"]) {
    await expect(main.getByRole("button", { name })).toHaveCount(1);
    await expect(pane(page, "eng").getByRole("button", { name })).toHaveCount(
      1
    );
  }
  await pause(page);

  const eng = await pane(page, "eng").boundingBox();
  await startDrag(page, await center(main.locator("[data-pane-drag]")), {
    x: (eng?.x ?? 0) + (eng?.width ?? 0) - 30,
    y: (eng?.y ?? 0) + (eng?.height ?? 0) / 2,
  });
  await expect(dropZone(page)).toHaveAttribute("data-pane-drop-zone", "column");
  await finishDrag(page);
  await expect
    .poll(async () => (await mainCard(page).boundingBox())?.x ?? 0)
    .toBeGreaterThanOrEqual(await right(pane(page, "eng")));
  await expect(main).toContainText("Message #design");

  await main.getByRole("button", { name: "Close pane" }).click();
  await expect(panes(page)).toHaveCount(0);
  await expect(main).toContainText("Message #eng");
  await expect(main.getByRole("button", { name: "Back" })).toHaveCount(0);
});

test("⌥-click on any in-app link opens a pane instead of downloading", async ({
  page,
}) => {
  await openDesign(page);
  const mainUrl = page.url();
  let downloads = 0;
  page.on("download", () => {
    downloads += 1;
  });
  await mainCard(page)
    .getByRole("link", { name: "Files" })
    .first()
    .click({ modifiers: ["Alt"] });
  await expect(panes(page)).toHaveCount(1);
  await expect(
    panes(page).getByRole("heading", { name: "All files" })
  ).toBeVisible();
  expect(page.url()).toBe(mainUrl);
  expect(downloads).toBe(0);
});

test("the calendar and settings open as panes like any other screen", async ({
  page,
}) => {
  await openDesign(page);
  await page
    .getByRole("navigation", { name: "Apps" })
    .getByRole("link", { name: "Calendar" })
    .click({ modifiers: ["Alt"] });
  const calendar = pane(page, "Calendar");
  await expect(calendar).toBeVisible();
  await expect(calendar.getByRole("button", { name: "Today" })).toBeVisible();
  await expect(calendar.locator("[data-pane-title]")).toHaveCount(1);
  await page.screenshot({ path: test.info().outputPath("calendar-pane.png") });

  await page.goto("/settings/profile");
  await expect(mainCard(page)).toBeVisible();
  await page
    .getByRole("navigation", { name: "Settings" })
    .getByRole("link", { name: "Appearance" })
    .click({ modifiers: ["Alt"] });
  const settings = pane(page, "Settings");
  await expect(settings).toBeVisible();
  await expect(
    settings.getByRole("combobox", { name: "Settings section" })
  ).toBeVisible();
  await expect(settings.locator('[data-slot="sidebar"]')).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath("settings-pane.png") });
});

test("the sidebar stays collapsed across sections and reloads", async ({
  page,
}) => {
  await openDesign(page);
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await toggleSidebar(page, "collapsed");
  await mainCard(page).getByRole("link", { name: "Files" }).first().click();
  await expect(
    mainCard(page).getByRole("heading", { name: "All files" })
  ).toBeVisible();
  const sidebar = page.locator('[data-slot="sidebar"][data-state]').first();
  await expect(sidebar).toHaveAttribute("data-state", "collapsed");
  await page.reload();
  await expect(sidebar).toHaveAttribute("data-state", "collapsed");
});

const jumpRow = (page: Page) => chatSidebar(page).locator("a[data-newest]");

const paneTitle = (page: Page) =>
  panes(page).first().locator("[data-pane-title]").first();

test("⌘J opens the newest unread in the main card, skipping what panes show", async ({
  page,
}) => {
  await openDesign(page);
  await expect(
    jumpRow(page).locator('[data-design="jump-newest"]')
  ).toBeVisible();
  const shown = (await jumpRow(page).getAttribute("href")) ?? "";
  await jumpRow(page).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Open in new pane" }).click();
  await expect(panes(page)).toHaveCount(1);
  const side = (await paneTitle(page).textContent()) ?? "";
  await expect(jumpRow(page)).not.toHaveAttribute("href", shown);
  const next = new URL(
    (await jumpRow(page).getAttribute("href")) ?? "",
    "http://chat"
  ).searchParams.get("conversation");
  await page.screenshot({ path: test.info().outputPath("jump-before.png") });

  await panes(page).first().click();
  await page.keyboard.press("ControlOrMeta+j");
  await expect(page).toHaveURL(new RegExp(`conversation=${next}`));
  await expect(panes(page)).toHaveCount(1);
  await expect(paneTitle(page)).toHaveText(side);
  await expect(mainCard(page)).toHaveAttribute("data-focused", "");
  await page.screenshot({ path: test.info().outputPath("jump-after.png") });
});

test("⌘J pressed quickly walks forward through unreads without bouncing back", async ({
  page,
}) => {
  await openDesign(page);
  for (const to of ["eng", "general", "customers"]) {
    const latest = mainCard(page).getByRole("article").last();
    await latest.hover();
    await latest.getByRole("button", { name: "More actions" }).click();
    await page.getByRole("menuitem", { name: "Mark unread" }).click();
    await sidebarLink(page, to).click();
    await expect(mainCard(page)).toContainText(`Message #${to}`);
  }
  const visited: string[] = [];
  for (const step of [1, 2, 3]) {
    const next =
      new URL(
        (await jumpRow(page).getAttribute("href")) ?? "",
        "http://chat"
      ).searchParams.get("conversation") ?? "";
    expect(visited).not.toContain(next);
    await page.keyboard.press("ControlOrMeta+j");
    await expect(page).toHaveURL(new RegExp(`conversation=${next}`));
    visited.push(next);
    await page.screenshot({
      path: test.info().outputPath(`jump-walk-${step}.png`),
    });
  }
});

test("⌘J from a new tab reaches the unread conversation behind it", async ({
  page,
}) => {
  await openDesign(page);
  while ((await jumpRow(page).count()) > 0) {
    const next = (await jumpRow(page).getAttribute("href")) ?? "";
    await page.keyboard.press("ControlOrMeta+j");
    await expect(page).toHaveURL(next);
  }
  await sidebarLink(page, "design").click();
  await expect(mainCard(page)).toContainText("Message #design");
  const latest = mainCard(page).getByRole("article").last();
  await latest.hover();
  await latest.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Mark unread" }).click();
  await page.getByRole("button", { name: "New tab" }).click();
  const newTab = page.getByRole("region", { name: "New tab" });
  await expect(newTab).toBeVisible();
  await expect(sidebarLink(page, "design")).toHaveAttribute("data-newest", "");
  await page.screenshot({ path: test.info().outputPath("new-tab-before.png") });
  await page.keyboard.press("ControlOrMeta+j");
  await expect(newTab).toBeHidden();
  await expect(mainCard(page)).toContainText("Message #design");
  await page.screenshot({ path: test.info().outputPath("new-tab-after.png") });
});
