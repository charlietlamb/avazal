import { expect, test } from "@playwright/test";

const out = "../../.hoplite/artifacts/one-pane";

test.use({ reducedMotion: "no-preference", contextOptions: {} });

for (const scheme of ["dark", "light"] as const) {
  test(`read row leaves ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "no-preference" });
    await page.route("**/v1/realtime/read**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
    await page.goto("/dev/chat?view=activity&state=design");
    const nav = page.getByRole("navigation").filter({ has: page.locator("[data-sidebar=menu-button], a") }).first();
    const rows = page.locator("aside a[href*='open='], [data-sidebar] a[href*='open=']");
    await expect(rows.first()).toBeVisible({ timeout: 30_000 });
    const before = await rows.count();
    const sidebar = page.locator("[data-sidebar=sidebar]").first();
    await sidebar.screenshot({ path: `${out}/real-${scheme}-before.png` });
    await rows.nth(1).click();
    await page.waitForTimeout(800);
    const opened = await rows.count();
    page.on("request", (r) => { if (r.method() !== "GET") console.log("REQ", r.method(), r.url()); });
    page.on("console", (m) => { if (m.type() === "error") console.log("CONSOLE", m.text().slice(0, 200)); });
    await page.keyboard.press("e");
    const counts: number[] = [];
    for (const ms of [40, 100, 160]) {
      await page.waitForTimeout(ms === 40 ? 40 : 60);
      counts.push(await page.locator("[inert]").count());
      await sidebar.screenshot({ path: `${out}/real-${scheme}-${ms}.png` });
    }
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${out}/real-${scheme}-after.png` });
    const after = await rows.count();
    const panes = await page.locator("[data-pane-id]").count();
    console.log(scheme, { before, opened, after, inertDuring: counts, panes, nav: await nav.count() });
    expect(after).toBeLessThan(opened);
  });
}
