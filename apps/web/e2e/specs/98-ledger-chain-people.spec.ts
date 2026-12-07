import { expect, test } from "@playwright/test";
import { createChainSource, deliverChains } from "../ledger/support/chain-seed";
import { signInWithTestOrg } from "../support";

const LOADED = 60_000;
const AUTHOR = "og2701";
const AVATAR = `https://github.com/${AUTHOR}.png?size=64`;

test.skip(
  !process.env.VITE_LEDGER_API_URL,
  "needs a stack started with VITE_LEDGER_API_URL"
);
test.use({ storageState: { cookies: [], origins: [] } });
test.setTimeout(180_000);

test("a chain whose only author has no linked person shows that account", async ({
  page,
}, info) => {
  await signInWithTestOrg(page);
  await page.goto("/chains");
  await expect(
    page.getByRole("heading", { level: 1, name: "Chains", exact: true })
  ).toBeVisible({ timeout: LOADED });
  const run = Date.now().toString(36);
  const title = `Unlinked author ${run}`;
  await deliverChains(
    await createChainSource(page, { actor: "github:user:{$.by}" }),
    run,
    [{ id: `ENG-${run}`, title, by: AUTHOR }]
  );
  const row = page.getByRole("link", { name: new RegExp(title) });
  await expect(async () => {
    await page.reload();
    await expect(row).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: LOADED });
  await expect(row.getByText(AUTHOR, { exact: true })).toBeVisible();
  await expect(row.locator(`img[src="${AVATAR}"]`)).toHaveCount(1);

  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.screenshot({ path: info.outputPath(`chains-${scheme}.png`) });
  }

  await row.click();
  await expect(
    page.getByRole("heading", { level: 2, name: title })
  ).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(`img[src="${AVATAR}"]`).first()).toBeVisible();
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.screenshot({ path: info.outputPath(`chain-${scheme}.png`) });
  }
});
