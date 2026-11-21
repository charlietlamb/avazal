import { expect, test } from "@playwright/test";

const out = "../../.hoplite/artifacts/truncate";

for (const scheme of ["dark", "light"] as const) {
  test(`long rows truncate ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    for (const tab of ["threads", "all"]) {
      await page.goto(`/dev/chat?view=activity&state=design&tab=${tab}`);
      const nav = page.locator("nav[aria-label='Followed threads'], nav[aria-label='Notifications conversations']").first();
      const link = nav.getByRole("link").first();
      await expect(link).toBeVisible({ timeout: 30_000 });
      const result = await link.evaluate((a) => {
        const span = a.querySelector("span.truncate") as HTMLElement;
        span.textContent = "server invoice cron: same Stripe invoices fail to load on every run and keep failing";
        const navEl = a.closest("nav") as HTMLElement;
        return {
          link: a.getBoundingClientRect().right,
          nav: navEl.getBoundingClientRect().right,
          clipped: span.scrollWidth > span.clientWidth,
          overflow: getComputedStyle(span).textOverflow,
        };
      });
      console.log(scheme, tab, result);
      expect(result.link).toBeLessThanOrEqual(result.nav);
      expect(result.clipped).toBe(true);
      await page.locator("[data-design=chat-sidebar], [data-sidebar=sidebar]").first().screenshot({ path: `${out}/${scheme}-${tab}.png` });
    }
  });
}
