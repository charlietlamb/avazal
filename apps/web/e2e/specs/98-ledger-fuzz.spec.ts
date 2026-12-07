import { expect, type Page, test } from "@playwright/test";
import { auditFocus, auditLayout } from "../ledger/support/layout-audit";
import { openLedger } from "../ledger/support/ledger-page";

const WIDTHS = [1440, 1024, 768, 375, 320] as const;
const FOCUS_WIDTHS = [1440, 375] as const;
const SCHEMES = ["light", "dark"] as const;
const HEIGHT = 900;
const CHAIN = `ENG-${"9".repeat(12)}`;

const PAGES: Readonly<Record<string, string>> = {
  log: "/?range=month",
  "log-chains": "/?range=month&view=chains",
  "log-pane": "/?range=month&open=evt_xmerged",
  event: "/events/evt_xmerged",
  "event-sparse": "/events/evt_xblank",
  sources: "/sources",
  "source-extreme": "/sources/src_extreme",
  "source-deliveries": "/sources/src_github",
  "sources-grid": "/sources?view=grid",
  chains: "/chains",
  chain: `/chains/${CHAIN}`,
  people: "/people",
  person: "/people/per_unbroken",
  "settings-general": "/settings/general",
  "settings-members": "/settings/members",
  "settings-people": "/settings/people",
  "settings-keys": "/settings/api-keys",
  "settings-profile": "/settings/profile",
  "settings-data": "/settings/data",
};

test.skip(
  Boolean(process.env.VITE_LEDGER_API_URL),
  "seeds worst-case data through the in-browser Ledger mock"
);
test.setTimeout(240_000);

const settle = (page: Page) =>
  page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      )
  );

for (const [name, path] of Object.entries(PAGES)) {
  test(`${name} survives worst-case data`, async ({ page }, info) => {
    await openLedger(page, path, { bulk: false, extreme: true });
    const issues: string[] = [];
    for (const width of WIDTHS) {
      for (const scheme of SCHEMES) {
        await page.setViewportSize({ width, height: HEIGHT });
        await page.emulateMedia({ colorScheme: scheme });
        await settle(page);
        await page.screenshot({
          path: info.outputPath(`${name}-${width}-${scheme}.png`),
        });
        const found = await auditLayout(page);
        issues.push(...found.map((issue) => `${width} ${scheme}: ${issue}`));
      }
    }
    for (const width of FOCUS_WIDTHS) {
      await page.setViewportSize({ width, height: HEIGHT });
      const found = await auditFocus(page);
      issues.push(...found.map((issue) => `${width} focus: ${issue}`));
    }
    expect(issues).toEqual([]);
  });
}
