import { expect, test } from "@playwright/test";
import { createChainSource, deliverChains } from "../ledger/support/chain-seed";
import { signInWithTestOrg } from "../support";

const LINKED = 90_000;
const MATCHER_PASSES_MS = 8000;
const SCHEMES = ["light", "dark"] as const;
const IMAGE = "/demo/avatars/ben.svg";

test.use({ viewport: { width: 1440, height: 900 }, timezoneId: "UTC" });
test.setTimeout(180_000);
test.skip(!process.env.VITE_LEDGER_API_URL, "needs the live Ledger matcher");

const lettersOf = (run: string) =>
  run.replace(/\d/g, (digit) => "abcdefghij"[Number(digit)] ?? "x");

test("accounts with the same unique name link themselves, and bots never become people", async ({
  page,
}, info) => {
  const run = Date.now().toString(36);
  const name = `Hana ${lettersOf(run)}`;
  const login = `hl${run}`;
  await signInWithTestOrg(page);
  const source = await createChainSource(page, { actor: "{$.by}" });
  await deliverChains(source, run, [
    {
      id: `GH-${run}`,
      title: `Ship it ${run}`,
      by: `github:user:${login}`,
      actorName: name,
    },
    {
      id: `SL-${run}`,
      title: `Shipped ${run}`,
      by: `slack:user:T${run}:U${run}`,
      actorName: name,
      actorImage: IMAGE,
    },
    { id: `GO-${run}`, title: `Ghost ${run}`, by: "github:user:ghost" },
    {
      id: `CA-${run}`,
      title: `Capy ${run}`,
      by: `linear:user:capy${run}`,
      actorName: "Capy",
    },
  ]);

  const row = page.getByRole("link", { name });
  await expect(async () => {
    await page.goto("/people");
    await expect(row).toHaveCount(1, { timeout: 3000 });
    await row.click();
    await expect(
      page.locator("aside").getByRole("button", { name: "Unlink" })
    ).toHaveCount(1, { timeout: 3000 });
  }).toPass({ timeout: LINKED });

  await expect(
    page.getByRole("heading", { level: 2, name, exact: true })
  ).toBeVisible();
  for (const label of ["GitHub", "Slack"]) {
    await expect(
      page.locator("aside").getByText(label, { exact: true })
    ).toBeVisible();
  }
  await expect(page.getByText(`Ship it ${run}`).first()).toBeVisible({
    timeout: LINKED,
  });
  await expect(page.getByText(`Shipped ${run}`).first()).toBeVisible();
  for (const scheme of SCHEMES) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.screenshot({
      path: info.outputPath(`autolinked-${scheme}.png`),
    });
  }

  await page.goto("/people");
  await expect(page.getByRole("link", { name })).toHaveCount(1);
  await expect(
    page.getByRole("main").getByRole("link", { name: "ghost" })
  ).toHaveCount(0);
  await expect(
    page.getByRole("main").getByRole("link", { name: "Capy" })
  ).toHaveCount(0);
  for (const scheme of SCHEMES) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.screenshot({ path: info.outputPath(`people-${scheme}.png`) });
  }

  await page.getByRole("link", { name }).click();
  await page.locator("aside").getByRole("button", { name: "Unlink" }).click();
  await page.waitForTimeout(MATCHER_PASSES_MS);
  await page.goto("/people");
  await expect(page.getByRole("link", { name })).toHaveCount(2);
});
