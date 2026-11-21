import { expect, test } from "@playwright/test";

const OUT = "/tmp/hoplite-claude-code/.hoplite/artifacts/one-pane";

test.use({
  reducedMotion: "no-preference",
  contextOptions: { reducedMotion: "no-preference" },
});

test.skip("read rows collapse out", async ({ page }) => {
  await page.goto("/dev/chat?view=activity&tab=unread");
  const list = page.getByRole("navigation").filter({ has: page.locator("li") }).first();
  const items = page.locator("li:has([data-sidebar=menu-button])");
  await expect(items.first()).toBeVisible();
  await page.waitForTimeout(800);
  const before = await items.count();
  await page.screenshot({ path: `${OUT}/unread-before.png` });
  console.log(
    await page.evaluate(() => {
      const node = document.querySelector("nav li");
      const key = Object.keys(node ?? {}).find((k) =>
        k.startsWith("__reactFiber")
      );
      // biome-ignore lint/suspicious/noExplicitAny: probe
      let fiber: any = key ? (node as any)[key] : null;
      while (fiber && !fiber.memoizedProps?.client?.getQueryCache) {
        fiber = fiber.return;
      }
      const client = fiber?.memoizedProps.client;
      const query = client
        ?.getQueryCache()
        .findAll()
        // biome-ignore lint/suspicious/noExplicitAny: probe
        .find((q: any) => Array.isArray(q.state.data?.rows));
      if (!query) {
        return "no sidebar query";
      }
      // biome-ignore lint/suspicious/noExplicitAny: probe
      client.setQueryData(query.queryKey, (data: any) => ({
        ...data,
        rows: data.rows.filter(
          // biome-ignore lint/suspicious/noExplicitAny: probe
          (row: any) => row.conversation.name !== "customers"
        ),
      }));
      return JSON.stringify(query.queryKey);
    })
  );
  for (const at of [40, 100, 160]) {
    await page.waitForTimeout(at === 40 ? 40 : 60);
    await page.screenshot({ path: `${OUT}/unread-${at}.png` });
  }
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/unread-after.png` });
  console.log("items", before, "->", await items.count(), await list.count());
});

test("thread row collapse frames", async ({ page }) => {
  await page.goto("/dev/chat?view=activity&tab=threads");
  const list = page.getByRole("navigation", { name: "Followed threads" });
  await expect(list.getByRole("link").first()).toBeVisible();
  await page.waitForTimeout(1200);
  const clip = { x: 50, y: 135, width: 280, height: 175 };
  await page.screenshot({ path: `${OUT}/collapse-0.png`, clip });
  await page.evaluate(() => {
    const wrapper = document.querySelector(
      'nav[aria-label="Followed threads"] li > div'
    );
    wrapper?.classList.replace("grid-rows-[1fr]", "grid-rows-[0fr]");
    wrapper?.classList.add("opacity-0");
    wrapper?.firstElementChild?.classList.add("overflow-hidden");
  });
  for (const at of [1, 2, 3, 4]) {
    await page.waitForTimeout(35);
    await page.screenshot({ path: `${OUT}/collapse-${at}.png`, clip });
  }
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/collapse-end.png`, clip });
});

for (const theme of ["dark", "light"] as const) {
  test(`one thread pane · ${theme}`, async ({ page }) => {
    await page.emulateMedia({
      colorScheme: theme,
      reducedMotion: "no-preference",
    });
    await page.goto("/dev/chat?view=activity&tab=threads");
    const list = page.getByRole("navigation", { name: "Followed threads" });
    const rows = list.getByRole("link");
    await expect(rows.first()).toBeVisible();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${OUT}/${theme}-open.png` });
    console.log(
      "rows",
      await rows.count(),
      "cards",
      await page.locator("[data-pane-card]").count()
    );
    await rows.nth(1).click();
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `${OUT}/${theme}-second.png` });
    console.log(
      "after click cards",
      await page.locator("[data-pane-card]").count(),
      await page.evaluate(() =>
        document.activeElement?.outerHTML.slice(0, 120)
      )
    );
    const before = await rows.count();
    await page.keyboard.press("j");
    await page.waitForTimeout(90);
    await page.screenshot({ path: `${OUT}/${theme}-leaving.png` });
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/${theme}-left.png` });
    console.log(
      "rows",
      before,
      "->",
      await rows.count(),
      "cards",
      await page.locator("[data-pane-card]").count()
    );
  });
}
