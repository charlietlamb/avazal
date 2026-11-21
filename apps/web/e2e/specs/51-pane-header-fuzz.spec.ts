import { expect, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  chatSidebar,
  openChat,
  prepareChat,
  sidebarLink,
} from "../chat";

test.use({ actionTimeout: 15_000 });

/* PANE_FUZZ_SEED=<n> replays one run; PANE_FUZZ_RUNS=<n> widens it;
   PANE_FUZZ_SHOTS=1 keeps a screenshot of every run. */
const SHOTS = Boolean(process.env.PANE_FUZZ_SHOTS);
const SEED = Number(process.env.PANE_FUZZ_SEED ?? 20_261_121);
const RUNS = Number(process.env.PANE_FUZZ_RUNS ?? 10);
const WIDTHS = [960, 1180, 1440, 1720] as const;
const HEIGHT = 900;

type Surface =
  | { readonly kind: "chat"; readonly name: string }
  | { readonly kind: "app"; readonly name: string };

const SURFACES: readonly Surface[] = [
  { kind: "chat", name: "design" },
  { kind: "chat", name: "eng" },
  { kind: "chat", name: "general" },
  { kind: "chat", name: "Ana Ruiz" },
  { kind: "chat", name: "Drafts & sent" },
  { kind: "chat", name: "Later" },
  { kind: "chat", name: "Threads" },
  { kind: "app", name: "Notifications" },
  { kind: "app", name: "Email" },
  { kind: "app", name: "Calendar" },
  { kind: "app", name: "Files" },
  { kind: "app", name: "Agents" },
];

test.use({
  storageState: CHAT_STATE,
  colorScheme: (process.env.PANE_FUZZ_SCHEME as "dark" | "light") ?? "dark",
});

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

const MODULUS = 2_147_483_647;

const random = (seed: number) => {
  let state = (Math.abs(Math.trunc(seed)) % (MODULUS - 1)) + 1;
  return () => {
    state = (state * 16_807) % MODULUS;
    return (state - 1) / (MODULUS - 1);
  };
};

const pick = <T>(next: () => number, items: readonly T[]) =>
  items[Math.floor(next() * items.length)] as T;

const scenarioOf = (next: () => number) => ({
  main: pick(next, SURFACES),
  panes: Array.from({ length: 1 + Math.floor(next() * 3) }, () =>
    pick(next, SURFACES)
  ),
  width: pick(next, WIDTHS),
});

const railLink = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Apps" }).getByRole("link", { name });

const linkOf = (page: Page, surface: Surface) =>
  surface.kind === "chat"
    ? chatSidebar(page)
        .getByRole("link")
        .filter({ has: page.getByText(surface.name, { exact: true }) })
        .first()
    : railLink(page, surface.name).first();

/* Beside an app the chat sidebar is gone, so a chat pane comes from Home. */
const paneLinkOf = (page: Page, surface: Surface, main: Surface) =>
  surface.kind === "chat" && main.kind === "app"
    ? railLink(page, "Home").first()
    : linkOf(page, surface);

const settle = (page: Page) =>
  expect(page.locator("html[data-layout-motion]")).toHaveCount(0);

const closePanes = async (page: Page) => {
  const close = page
    .locator("[data-pane-surface]")
    .getByRole("button", { name: "Close pane" });
  while ((await close.count()) > 0) {
    await close.first().click();
    await settle(page);
  }
};

const showChatSidebar = async (page: Page) => {
  await railLink(page, "Home").first().click();
  await expect(sidebarLink(page, "design").first()).toBeVisible();
};

/* Every visible card: its bar (one header, or a surface's and its thread's
   side by side) sits at the top, fits its width, carries Back and Close pane
   exactly once, and has no second title row stacked under it. */
const cardProblems = (page: Page) =>
  page.locator("[data-pane-card] > *").evaluateAll((cards) => {
    const problems: string[] = [];
    const visible = (element: Element) => {
      const box = element.getBoundingClientRect();
      return (
        box.width > 0 &&
        box.height > 0 &&
        getComputedStyle(element).visibility !== "hidden"
      );
    };
    for (const card of cards.filter(visible)) {
      const name =
        card.querySelector("[data-pane-title]")?.textContent?.trim() ||
        card.getAttribute("data-pane-surface") ||
        "main";
      const box = card.getBoundingClientRect();
      const bars = [
        ...card.querySelectorAll<HTMLElement>("[data-pane-drag]"),
      ].filter(visible);
      if (bars.length === 0) {
        problems.push(`${name}: no pane bar`);
        continue;
      }
      for (const bar of bars) {
        const top = bar.getBoundingClientRect();
        if (top.top - box.top > 6) {
          problems.push(
            `${name}: bar sits ${top.top - box.top}px below the top`
          );
        }
        if (Math.round(top.height) !== 44) {
          problems.push(`${name}: bar is ${top.height}px tall`);
        }
        if (bar.scrollWidth > bar.clientWidth + 1) {
          problems.push(
            `${name}: bar overflows (${bar.scrollWidth} > ${bar.clientWidth})`
          );
        }
        const stacked = [...card.querySelectorAll("header")].filter((other) => {
          if (
            bars.includes(other) ||
            bar.contains(other) ||
            !visible(other) ||
            other.matches("[role=toolbar]") ||
            other.querySelector("[role=tablist], nav") !== null
          ) {
            return false;
          }
          const at = other.getBoundingClientRect();
          const overlaps = at.left < top.right && at.right > top.left;
          return overlaps && Math.abs(at.top - top.bottom) < 4;
        });
        if (stacked.length > 0) {
          problems.push(`${name}: a second header sits under the pane bar`);
        }
      }
      for (const label of ["Back", "Close pane"]) {
        const buttons = bars.flatMap((bar) =>
          [...bar.querySelectorAll(`button[aria-label="${label}"]`)].filter(
            visible
          )
        );
        const at = buttons[0]?.getBoundingClientRect();
        if (
          buttons.length !== 1 ||
          at === undefined ||
          at.left < box.left ||
          at.right > box.right + 0.5
        ) {
          problems.push(`${name}: ${buttons.length} × ${label}, or clipped`);
        }
      }
    }
    return problems;
  });

test("every pane card shows one collapsed header, whatever the layout", async ({
  page,
}) => {
  test.setTimeout(RUNS * 45_000);
  const next = random(SEED);
  await page.setViewportSize({ width: 1440, height: HEIGHT });
  await openChat(page);
  const failures: string[] = [];
  for (let run = 0; run < RUNS; run++) {
    const scenario = scenarioOf(next);
    const label = `run ${run} (seed ${SEED}) ${scenario.width}px main=${scenario.main.name} panes=${scenario.panes.map((p) => p.name).join(",")}`;
    await page.setViewportSize({ width: scenario.width, height: HEIGHT });
    if (scenario.main.kind === "chat") {
      await showChatSidebar(page);
    }
    await linkOf(page, scenario.main).click();
    await settle(page);
    await closePanes(page);
    for (const surface of scenario.panes) {
      const link = paneLinkOf(page, surface, scenario.main);
      if (!(await link.isVisible())) {
        continue;
      }
      const before = await page.locator("[data-pane-surface]").count();
      await link.click({ modifiers: ["Alt"] });
      await settle(page);
      if ((await page.locator("[data-pane-surface]").count()) === before) {
        break;
      }
    }
    await page.waitForTimeout(400);
    const opened = await page.locator("[data-pane-surface]").count();
    const problems = opened === 0 ? [] : await cardProblems(page);
    if (problems.length > 0 || SHOTS) {
      await page.screenshot({
        path: test.info().outputPath(`fuzz-run-${run}.png`),
      });
    }
    if (problems.length > 0) {
      failures.push(`${label}\n  ${problems.join("\n  ")}`);
    }
  }
  expect(failures, failures.join("\n")).toEqual([]);
});
