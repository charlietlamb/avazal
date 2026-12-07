import { expect, test } from "@playwright/test";
import {
  createChainSource,
  deliverChains,
  type SeedChain,
} from "../ledger/support/chain-seed";
import { signInWithTestOrg } from "../support";

const LOADED = 60_000;
const RECENT = 105;
const OLDEST = "ENG-7001";
const OLDEST_TITLE = "Ancient billing rewrite";
const RECENT_ROW = /Recent work/;
const SEARCHED = /q=ancient/;

test.skip(
  !process.env.VITE_LEDGER_API_URL,
  "needs a stack started with VITE_LEDGER_API_URL"
);
test.use({ storageState: { cookies: [], origins: [] } });
test.setTimeout(240_000);

const chain = (id: string, title: string, by: string): SeedChain => ({
  id,
  title,
  by,
});

test("search and state filters reach chains beyond the newest hundred", async ({
  page,
}) => {
  await signInWithTestOrg(page);
  await page.goto("/chains");
  await expect(
    page.getByRole("heading", { level: 1, name: "Chains", exact: true })
  ).toBeVisible({ timeout: LOADED });

  const sourceId = await createChainSource(page);
  const run = Date.now().toString(36);
  await deliverChains(sourceId, `old-${run}`, [
    chain(OLDEST, OLDEST_TITLE, `old-${run}`),
  ]);
  await page.waitForTimeout(1500);
  await deliverChains(
    sourceId,
    `new-${run}`,
    Array.from({ length: RECENT }, (_, index) =>
      chain(`ENG-${8000 + index}`, `Recent work ${index}`, `new-${run}`)
    )
  );

  const row = page.getByRole("link", { name: new RegExp(OLDEST_TITLE) });
  const recent = page.getByRole("link", { name: RECENT_ROW });
  await expect(async () => {
    await page.goto("/chains");
    await expect(recent).toHaveCount(100, { timeout: 3000 });
  }).toPass({ timeout: LOADED });
  await expect(row).toHaveCount(0);

  const search = page.getByPlaceholder("Search chains");
  await search.pressSequentially("ancient");
  await expect(page).toHaveURL(SEARCHED);
  await expect(row).toBeVisible({ timeout: LOADED });
  await expect(recent).toHaveCount(0);

  await search.fill(`${OLDEST} nobody`);
  await expect(row).toHaveCount(0);

  await page.goto(`/chains?q=${OLDEST}&state=todo`);
  await expect(row).toBeVisible({ timeout: LOADED });
  await page.goto(`/chains?q=${OLDEST}&state=shipped`);
  await expect(row).toHaveCount(0);
});
