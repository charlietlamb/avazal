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

test("chains and searches past the first hundred load as you scroll", async ({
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
  const more = page.getByRole("status", { name: "Loading more chains" });
  const scrollToEnd = async () => {
    await expect(async () => {
      if ((await more.count()) > 0) {
        await more.scrollIntoViewIfNeeded();
      }
      await expect(more).toHaveCount(0, { timeout: 2000 });
    }).toPass({ timeout: LOADED });
  };

  await expect(async () => {
    await page.goto("/chains");
    await expect(recent.first()).toBeVisible({ timeout: 3000 });
    await expect(more).toBeVisible();
    await expect(row).toHaveCount(0);
    await scrollToEnd();
    await expect(recent).toHaveCount(RECENT, { timeout: 3000 });
  }).toPass({ timeout: LOADED });
  await expect(row).toHaveCount(1);

  await page.goto("/chains?q=recent%20work");
  await expect(more).toBeVisible({ timeout: LOADED });
  expect(await recent.count()).toBeLessThan(RECENT);
  await scrollToEnd();
  await expect(recent).toHaveCount(RECENT);
  await expect(row).toHaveCount(0);

  await page.goto("/chains");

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
