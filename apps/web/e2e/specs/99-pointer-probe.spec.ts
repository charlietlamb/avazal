import { expect, test } from "@playwright/test";
import { expectHydrated } from "../hydration";

test("cold filter pointer probe", async ({ page }) => {
  await page.addInitScript(() => {
    const events: unknown[] = [];
    (window as any).__probe = events;
    for (const name of ["pointerdown", "mousedown", "focus", "pointerup", "mouseup", "click"]) {
      document.addEventListener(name, (event) => {
        const el = event.target as Element;
        if (el?.closest?.('[data-design="todo-filter"]')) {
          (window as any).__filter = el;
          events.push({ name, time: performance.now(), html: el.outerHTML });
        }
      }, true);
    }
    new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const removed of m.removedNodes) {
          if ((removed as Element)?.matches?.('[data-design="todo-filter"]') || (removed as Element)?.querySelector?.('[data-design="todo-filter"]')) {
            events.push({ removed: (removed as Element).outerHTML.slice(0, 700), time: performance.now() });
          }
        }
        if ((m.target as Element)?.matches?.('[data-design="todo-filter"]')) {
          events.push({ mutation: m.attributeName, value: (m.target as Element).getAttribute(m.attributeName!), time: performance.now() });
        }
      }
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-expanded"] });
  });
  await page.goto("/dev/todo-sheet");
  const filter = page.getByRole("button", { name: "Filter", exact: true });
  await expectHydrated(filter);
  await filter.click();
  try {
    await expect(page.getByRole("textbox", { name: "Filter…" })).toBeVisible();
  } finally {
    console.log(JSON.stringify(await page.evaluate(() => ({ events: (window as any).__probe, final: document.querySelector('[data-design="todo-filter"]')?.outerHTML, connected: (window as any).__filter?.isConnected }))));
  }
});
