import { expect, test } from "@playwright/test";
import { createChainSource, deliverChains } from "../ledger/support/chain-seed";
import { signInWithTestOrg } from "../support";

test.skip(!process.env.VITE_LEDGER_API_URL, "needs live stack");
test.use({ storageState: { cookies: [], origins: [] } });
test.setTimeout(180_000);

test("shots", async ({ page }) => {
  await signInWithTestOrg(page);
  await page.goto("/chains");
  const sourceId = await createChainSource(page);
  await deliverChains(
    sourceId,
    "shots",
    ["Billing rewrite", "Login redirect bug", "Billing export", "Docs"].map(
      (title, index) => ({ id: `ENG-${500 + index}`, title, by: "shots" })
    )
  );
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto("/chains?q=billing");
    await expect(page.getByText("Billing export")).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByText("Docs")).toHaveCount(0);
    await page.screenshot({ path: `/tmp/chains-${scheme}.png` });
  }
});
