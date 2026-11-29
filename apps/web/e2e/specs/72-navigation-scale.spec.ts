import { expect, type Page, test } from "@playwright/test";
import {
  recordRenders,
  scriptingMs,
  takeRenders,
  totalRenders,
} from "../render-probe";

const LARGE_CHAT = "/dev/chat?state=large";
const CHANNEL_VIEW = `${LARGE_CHAT}&conversation=chcv_c0large0`;
const CHAT_SIDEBAR = "[data-design=chat-sidebar]";
const commandMenu = (page: Page) =>
  page.getByRole("dialog", { name: "Command menu" });
const firstOption = (page: Page) =>
  commandMenu(page).getByRole("option").first();
const QUERY = "eng-alerts-100";
const PLACES_REQUESTS = /\/v1\/chat\/(workspaces|sidebar)(\?|$)/;
const BUMPS = 20;
const REFETCHES = 5;
const MENU_OPENS = 3;
const TOP_COMPONENTS = 8;

interface Sample {
  readonly action: string;
  readonly ms: number;
  readonly renders: number;
}

const samples: Sample[] = [];

test.use({ viewport: { width: 1440, height: 900 } });

const nextFrame = (page: Page) =>
  page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => setTimeout(resolve, 0))
      )
  );

const median = (values: readonly number[]) =>
  values.toSorted((left, right) => left - right)[
    Math.floor(values.length / 2)
  ] ?? 0;

const sample = async (
  page: Page,
  action: string,
  times: number,
  act: () => Promise<unknown>
) => {
  const costs: number[] = [];
  const counts = new Map<string, number>();
  for (let run = 0; run < times; run += 1) {
    await takeRenders(page);
    costs.push(await scriptingMs(page, act));
    for (const [name, count] of Object.entries(await takeRenders(page))) {
      counts.set(name, (counts.get(name) ?? 0) + count);
    }
  }
  const result = {
    action,
    ms: Math.round(median(costs)),
    renders: Math.round(totalRenders(Object.fromEntries(counts)) / times),
  };
  samples.push(result);
  const top = [...counts]
    .toSorted((left, right) => right[1] - left[1])
    .slice(0, TOP_COMPONENTS)
    .map(([name, count]) => `${name}×${Math.round(count / times)}`)
    .join(" ");
  console.log(
    `${action}: ${result.ms}ms script, ${result.renders} renders (${top})`
  );
  return result;
};

const keepSeededPlaces = (page: Page) =>
  page.route(PLACES_REQUESTS, (route) => route.abort());

const openLarge = async (page: Page, url: string, label: string) => {
  await page.goto("about:blank");
  const started = Date.now();
  await page.goto(url);
  const links = page.locator(CHAT_SIDEBAR).getByRole("link");
  await expect(links.first()).toBeVisible({ timeout: 60_000 });
  samples.push({
    action: `${label} first paint`,
    ms: Date.now() - started,
    renders: 0,
  });
  await nextFrame(page);
  const count = await links.count();
  console.log(`${label} links in DOM: ${count}`);
  await sample(page, `${label} unread bump`, BUMPS, async () => {
    await page.evaluate(() => window.__largeFixture?.bump());
    await nextFrame(page);
  });
  const refetch = await sample(
    page,
    `${label} refetch`,
    REFETCHES,
    async () => {
      await page.evaluate(() => window.__largeFixture?.refetch());
      await nextFrame(page);
    }
  );
  expect(refetch.renders).toBeGreaterThan(0);
  return count;
};

test("a large workspace keeps the sidebar and ⌘K responsive", async ({
  page,
}, info) => {
  test.setTimeout(300_000);
  await keepSeededPlaces(page);
  await recordRenders(page);
  const activityLinks = await openLarge(page, LARGE_CHAT, "activity");
  const sidebarLinks = await openLarge(page, CHANNEL_VIEW, "sidebar");
  await sample(page, "⌘K open", MENU_OPENS, async () => {
    await page.keyboard.press("ControlOrMeta+k");
    await expect(firstOption(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(commandMenu(page)).toHaveCount(0);
  });
  await page.keyboard.press("ControlOrMeta+k");
  await expect(firstOption(page)).toBeVisible();
  const box = commandMenu(page).getByRole("combobox");
  const keystrokes: number[] = [];
  let typed = "";
  await takeRenders(page);
  for (const key of QUERY) {
    typed += key;
    keystrokes.push(
      await scriptingMs(page, async () => {
        await box.press(key);
        await expect(box).toHaveValue(typed);
      })
    );
  }
  await expect(firstOption(page)).toContainText(`${QUERY}Channel`);
  samples.push({
    action: "⌘K keystroke",
    ms: Math.round(median(keystrokes)),
    renders: Math.round(totalRenders(await takeRenders(page)) / QUERY.length),
  });
  console.log(`⌘K keystrokes: ${keystrokes.map(Math.round).join(", ")}ms`);
  await info.attach("navigation-scale.json", {
    body: JSON.stringify({ activityLinks, sidebarLinks, samples }, null, 2),
    contentType: "application/json",
  });
});
