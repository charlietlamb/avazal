import { expect, test } from "@playwright/test";
import { createChainSource, deliverChains } from "../ledger/support/chain-seed";
import { signInWithTestOrg } from "../support";

test.skip(
  !process.env.VITE_LEDGER_API_URL,
  "needs a stack started with VITE_LEDGER_API_URL"
);
test.use({ storageState: { cookies: [], origins: [] } });
test.setTimeout(240_000);

const TITLE =
  "Billing export drops every invoice line whose customer name contains a combining mark or an extremely long unbroken token like Aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const PERSON =
  "maximiliana-alexandrovna-konstantinopolous-wetherington-smythe-oduya";

test("narrow chain rows with long text", async ({ page }) => {
  await signInWithTestOrg(page);
  await page.goto("/chains");
  const sourceId = await createChainSource(page);
  const run = Date.now().toString(36);
  await deliverChains(sourceId, `narrow-${run}`, [
    { id: `ENG-${"9".repeat(14)}`, title: TITLE, by: PERSON },
    { id: "ENG-4242", title: "Short neighbour row", by: "ada" },
  ]);
  const row = page.getByRole("link", { name: /Billing export drops/ });
  await expect(async () => {
    await page.goto("/chains");
    await expect(row).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 60_000 });
  for (const width of [768, 1024]) {
    for (const scheme of ["light", "dark"] as const) {
      await page.setViewportSize({ width, height: 700 });
      await page.emulateMedia({ colorScheme: scheme });
      await page.waitForTimeout(400);
      await page.screenshot({
        path: `/tmp/shots/chains-live-${width}-${scheme}.png`,
      });
    }
  }
});
