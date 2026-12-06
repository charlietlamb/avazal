import { test } from "@playwright/test";
import { createChainSource, deliverChains } from "../ledger/support/chain-seed";
import { signInWithTestOrg } from "../support";

test.setTimeout(120_000);
test.use({ storageState: { cookies: [], origins: [] } });

test("debug", async ({ page }) => {
  await signInWithTestOrg(page);
  await page.goto("/chains");
  const sourceId = await createChainSource(page);
  await deliverChains(sourceId, "dbg", [
    { id: "ENG-7001", title: "Ancient", by: "dbg" },
  ]);
  await page.waitForTimeout(5000);
  for (const op of ["work.list", "events.search", "deliveries.list"]) {
    const r = await page.request.post(`/api/ledger/v1/${op}`, {
      data: op === "deliveries.list" ? { sourceId } : { limit: 5 },
    });
    console.log(op, r.status(), (await r.text()).slice(0, 700));
  }
});
