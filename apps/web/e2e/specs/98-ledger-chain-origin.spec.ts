import { expect, type Page, test } from "@playwright/test";
import { createChainSource, deliverChains } from "../ledger/support/chain-seed";
import { openLedger } from "../ledger/support/ledger-page";
import { signInWithTestOrg } from "../support";

const LOADED = 60_000;
const live = Boolean(process.env.VITE_LEDGER_API_URL);
const PLAIN_KEY_LINK = /^ENG-409, /;
const OPEN_ACTION = /^Open in /;

interface Origin {
  readonly key: string;
  readonly label: string;
  readonly url: string;
}

const expectOrigin = async (page: Page, { key, label, url }: Origin) => {
  await expect(
    page.getByRole("link", { name: `${key}, ${label}` })
  ).toHaveAttribute("href", url);
  const action = page.getByRole("complementary").getByRole("link", {
    name: label,
  });
  await expect(action).toHaveAttribute("href", url);
  await expect(action).toHaveAttribute("target", "_blank");
};

const MOCK: readonly (Origin & { readonly id: string })[] = [
  {
    id: "ENG-418",
    key: "ENG-418",
    label: "Open in Linear",
    url: "https://linear.app/avazal/issue/ENG-418",
  },
  {
    id: "wrk_avazal_1402",
    key: "avazal#1402",
    label: "Open in GitHub",
    url: "https://github.com/avazal/avazal/pull/1402",
  },
  {
    id: "wrk_avazal_1388",
    key: "avazal#1388",
    label: "Open in GitHub",
    url: "https://github.com/avazal/avazal/issues/1388",
  },
];

test.describe("mock", () => {
  test.skip(live, "reads the in-browser Ledger mock");

  for (const origin of MOCK) {
    test(`${origin.key} opens in its provider`, async ({ page }) => {
      await openLedger(page, `/chains/${origin.id}`);
      await expectOrigin(page, origin);
    });
  }

  test("the pull request chain in light and dark", async ({ page }, info) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openLedger(page, "/chains/wrk_avazal_1402");
    await page
      .getByRole("link", { name: "avazal#1402, Open in GitHub" })
      .hover();
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.screenshot({
        path: info.outputPath(`chain-${colorScheme}.png`),
      });
    }
  });

  test("a chain without a stored URL keeps a plain key and no action", async ({
    page,
  }) => {
    await openLedger(page, "/chains/ENG-409");
    await expect(
      page.getByText("ENG-409", { exact: true }).first()
    ).toBeVisible();
    await expect(page.getByRole("link", { name: PLAIN_KEY_LINK })).toHaveCount(
      0
    );
    await expect(
      page.getByRole("complementary").getByRole("link", { name: OPEN_ACTION })
    ).toHaveCount(0);
  });
});

test.describe("live", () => {
  test.skip(!live, "needs a stack started with VITE_LEDGER_API_URL");
  test.use({ storageState: { cookies: [], origins: [] } });
  test.setTimeout(180_000);

  test("each anchor kind opens its stored provider URL", async ({ page }) => {
    await signInWithTestOrg(page);
    await page.goto("/chains");
    await expect(
      page.getByRole("heading", { level: 1, name: "Chains", exact: true })
    ).toBeVisible({ timeout: LOADED });
    const run = Date.now().toString(36);
    const chains = [
      {
        subject: `linear:ORG-${run}`,
        label: "Open in Linear",
        url: `https://linear.app/e2e/issue/ORG-${run}`,
      },
      {
        subject: `github:e2e/app${run}/pull/7`,
        label: "Open in GitHub",
        url: `https://github.com/e2e/app${run}/pull/7`,
      },
      {
        subject: `github:e2e/app${run}/issues/8`,
        label: "Open in GitHub",
        url: `https://github.com/e2e/app${run}/issues/8`,
      },
    ].map((chain, n) => ({
      ...chain,
      id: `${run}-${n}`,
      title: `Origin ${chain.label} ${run} ${n}`,
      by: run,
    }));
    await deliverChains(
      await createChainSource(page, { subject: "{$.subject}", url: "$.url" }),
      run,
      chains
    );
    for (const chain of chains) {
      await page.goto("/chains");
      const row = page.getByRole("link", { name: new RegExp(chain.title) });
      await expect(async () => {
        await page.reload();
        await expect(row).toBeVisible({ timeout: 5000 });
      }).toPass({ timeout: LOADED });
      await row.click();
      await expect(
        page.getByRole("heading", { level: 2, name: chain.title })
      ).toBeVisible({ timeout: 15_000 });
      const key = await page
        .getByRole("link", { name: new RegExp(`, ${chain.label}$`) })
        .textContent();
      await expectOrigin(page, { ...chain, key: key ?? "" });
    }
  });
});
