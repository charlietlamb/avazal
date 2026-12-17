import { expect, type Locator, test } from "@playwright/test";
import { createChainSource, deliverChains } from "../ledger/support/chain-seed";

const WORK = "**/api/ledger/v1/work.get";
const CHAIN_COUNT = 28;
const COLD_REVEAL_BUDGET_MS = 280;

test.skip(
  !process.env.VITE_LEDGER_API_URL && process.env.E2E_WEB_MODE !== "production",
  "needs the Ledger API"
);

const openAndMeasure = (row: Locator) =>
  row.evaluate(
    (button: HTMLButtonElement) => {
      const start = performance.now();
      return new Promise<number>((resolve) => {
        const observer = new MutationObserver(() => {
          if (
            document.querySelector(
              'aside[aria-label="Event"] section[aria-label="Chain"]'
            )
          ) {
            observer.disconnect();
            resolve(Math.round(performance.now() - start));
          }
        });
        observer.observe(document.body, { childList: true, subtree: true });
        button.click();
      });
    },
    undefined,
    { timeout: 10_000 }
  );

test("Log warms one intended chain and keeps the preview correct and live", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await page.route(
    (url) => !url.hostname.endsWith(".localhost"),
    (route) => route.abort()
  );
  await page.goto("/log");
  const run = Date.now().toString(36).toUpperCase();
  const issue = (suffix: string) => `linear:PREVIEW-${run}-${suffix}`;
  const seed = (id: string, title: string, subject: string) => ({
    id: `${run}-${id}`,
    subject,
    title,
    by: `tester-${id}`,
  });
  const title = `Synthetic warm event ${run}`;
  const coldTitle = `Synthetic cold event ${run}`;
  const delayedTitle = `Synthetic delayed event ${run}`;
  const unlinkedTitle = `Synthetic unlinked event ${run}`;
  const source = await createChainSource(page, { subject: "{$.subject}" });
  await deliverChains(source, run, [
    ...Array.from({ length: CHAIN_COUNT - 1 }, (_, index) =>
      seed(String(index), `Synthetic update ${index}`, issue("A"))
    ),
    seed("warm", title, issue("A")),
    seed("cold", coldTitle, issue("B")),
    seed("delayed", delayedTitle, issue("C")),
    seed("unlinked", unlinkedTitle, `webhook:${run}`),
  ]);
  const row = (name: string) =>
    page
      .getByTestId("log-scroll")
      .getByRole("button")
      .filter({ hasText: name });
  const warm = row(title);
  const cold = row(coldTitle);
  const delayed = row(delayedTitle);
  const unlinked = row(unlinkedTitle);
  await expect(async () => {
    await page.reload();
    await expect(warm).toContainText(`PREVIEW-${run}-A`, { timeout: 3000 });
    await expect(cold).toContainText(`PREVIEW-${run}-B`, { timeout: 3000 });
    await expect(delayed).toContainText(`PREVIEW-${run}-C`, { timeout: 3000 });
    await expect(unlinked).toBeVisible();
  }).toPass({ timeout: 45_000 });

  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 150,
    downloadThroughput: 1_250_000,
    uploadThroughput: 625_000,
  });
  const refs: string[] = [];
  const warmGate = Promise.withResolvers<void>();
  const delayedGate = Promise.withResolvers<void>();
  await page.route(WORK, async (route) => {
    const { ref } = route.request().postDataJSON() as { ref: string };
    refs.push(ref);
    if (refs.length === 1) {
      await warmGate.promise;
    } else if (refs.length === 3) {
      await delayedGate.promise;
    }
    await route.continue();
  });
  const pane = page.getByRole("complementary", { name: "Event" });
  const chain = pane.getByRole("region", { name: "Chain", exact: true });
  const heading = pane.getByRole("heading");
  const current = chain.locator('[aria-current="true"]');
  const expectSelection = async (name: string) => {
    await expect(heading).toHaveText(name);
    await expect(current).toBeVisible();
    await current.click();
    await expect(heading).toHaveText(name);
  };
  const close = async () => {
    await pane.getByRole("button", { name: "Close", exact: true }).click();
    await expect(pane).toBeHidden();
  };

  expect(refs).toHaveLength(0);
  const preloaded = page.waitForResponse((response) =>
    response.url().endsWith("/work.get")
  );
  const warmEvent = page.waitForResponse((response) =>
    response.url().endsWith("/events.get")
  );
  await warm.hover();
  expect((await warmEvent).ok()).toBe(true);
  await expect.poll(() => refs.length).toBe(1);
  const otherEvent = page.waitForResponse((response) =>
    response.url().endsWith("/events.get")
  );
  try {
    await delayed.focus();
    expect((await otherEvent).ok()).toBe(true);
    expect(refs).toHaveLength(1);
  } finally {
    warmGate.resolve();
  }
  expect((await preloaded).ok()).toBe(true);
  const warmed = await openAndMeasure(warm);
  await expect(
    chain.getByText(`${CHAIN_COUNT} events`, { exact: true })
  ).toBeVisible();
  await expectSelection(title);
  expect(refs).toHaveLength(1);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await pane.screenshot({
      path: info.outputPath(`log-chain-preview-${colorScheme}.png`),
    });
  }

  await close();
  const repeat = await openAndMeasure(warm);
  await expectSelection(title);
  expect(refs).toHaveLength(1);
  await close();

  const coldOpen = await openAndMeasure(cold);
  await expectSelection(coldTitle);
  expect(refs).toHaveLength(2);
  console.log(JSON.stringify({ warmed, repeat, cold: coldOpen }));
  expect(coldOpen).toBeLessThan(COLD_REVEAL_BUDGET_MS);

  const lateResponse = page.waitForResponse((response) =>
    response.url().endsWith("/work.get")
  );
  try {
    await delayed.evaluate((button: HTMLButtonElement) => button.click());
    await expect.poll(() => refs.length).toBe(3);
    await expect(heading).toHaveText(delayedTitle);
    await expect(chain).toBeHidden();
    await unlinked.evaluate((button: HTMLButtonElement) => button.click());
    await expect(heading).toHaveText(unlinkedTitle);
  } finally {
    delayedGate.resolve();
  }

  expect((await lateResponse).ok()).toBe(true);
  expect(new Set(refs).size).toBe(3);
  await expect(chain).toBeHidden();
  await expect(heading).toHaveText(unlinkedTitle);
  await warm.click();
  await expectSelection(title);
  await deliverChains(source, `${run}-live`, [
    seed("live", "Synthetic live update", issue("A")),
  ]);
  await expect(
    chain.getByText(`${CHAIN_COUNT + 1} events`, { exact: true })
  ).toBeVisible();
  await expectSelection(title);
});
