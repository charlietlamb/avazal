import { mkdirSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import {
  layoutScore,
  recordShifts,
  settle,
  shiftReport,
  takeShifts,
} from "../layout-shift";
import { mockOnly } from "../ledger/support/tier";
import { BUSY } from "../loaded";

const HOLD_MS = 3000;
const SHOT_AFTER_MS = 700;
const INSTANT = ["auth.getSession", "members.list", "settings.get"];
const LIVE = "events.tail";
const PAGED = "events.search";
const NEVER_MS = 600_000;
const FIRST_LOAD = BUSY.split(", ")
  .map((selector) => `${selector}:not([aria-label="Loading older events"])`)
  .join(", ");

const PAGES = [
  ["log", "/"],
  ["log-chains", "/?view=chains"],
  ["event-pane", "/?open=evt_01log1042githubmerged1184"],
  ["inbox", "/inbox"],
  ["chains", "/chains"],
  ["chain", "/chains/ENG-412"],
  ["people", "/people"],
  ["person", "/people/per_priya5"],
  ["sources", "/sources"],
  ["source", "/sources/src_support_desk"],
  ["triggers", "/triggers"],
  ["trigger", "/triggers/trg_nudge_reviews"],
  ["settings-profile", "/settings/profile"],
  ["settings-sessions", "/settings/sessions"],
  ["settings-general", "/settings/general"],
  ["settings-members", "/settings/members"],
  ["settings-people", "/settings/people"],
  ["settings-api-keys", "/settings/api-keys"],
  ["settings-data", "/settings/data"],
] as const;

interface HeldWindow {
  __heldAt?: number;
}

const shots = process.env.SKELETON_SHOTS;

mockOnly();
test.use({ colorScheme: "dark", viewport: { width: 1440, height: 900 } });

const holdLedger = (page: Page) =>
  page.addInitScript(
    ({ ms, instant, live, paged, never }) => {
      const store = window as HeldWindow;
      const held = new Set<string>();
      window.__LEDGER_FIXTURE__ = {
        bulk: false,
        delay: new Proxy<Record<string, number>>(
          {},
          {
            get: (_, key) => {
              const name = String(key);
              if (name === live || (name === paged && held.has(name))) {
                return never;
              }
              if (instant.includes(name) || held.has(name)) {
                return 0;
              }
              held.add(name);
              store.__heldAt ??= performance.now();
              return ms;
            },
          }
        ),
      };
    },
    { ms: HOLD_MS, instant: INSTANT, live: LIVE, paged: PAGED, never: NEVER_MS }
  );

const untilHeld = (page: Page) =>
  page.waitForFunction(
    (after) => {
      const at = (window as HeldWindow).__heldAt;
      return at !== undefined && performance.now() - at > after;
    },
    SHOT_AFTER_MS,
    { timeout: 30_000 }
  );

const capture = async (page: Page, name: string, state: string) => {
  if (shots) {
    mkdirSync(shots, { recursive: true });
    await page.screenshot({ path: `${shots}/${name}-${state}.png` });
  }
};

for (const [name, path] of PAGES) {
  test(`${name} loads from its skeleton without a layout shift`, async ({
    page,
  }) => {
    await recordShifts(page);
    await holdLedger(page);
    await page.goto(path);
    await untilHeld(page);
    await capture(page, name, "loading");
    await expect(page.locator(FIRST_LOAD)).toHaveCount(0, { timeout: 15_000 });
    await settle(page);
    await capture(page, name, "loaded");
    const shifts = await takeShifts(page);
    expect(layoutScore(shifts), shiftReport(shifts)).toBe(0);
  });
}
