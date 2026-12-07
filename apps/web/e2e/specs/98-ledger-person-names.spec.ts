import { expect, type Page, test } from "@playwright/test";
import { createChainSource, deliverChains } from "../ledger/support/chain-seed";
import { signInWithTestOrg } from "../support";

const LOADED = 60_000;
const LINEAR_ID = "31294a88-2831-4f8c-b4f1-1f6d9bd03745";
const SCHEMES = ["light", "dark"] as const;

test.skip(
  !process.env.VITE_LEDGER_API_URL,
  "needs a stack started with VITE_LEDGER_API_URL"
);
test.use({
  storageState: { cookies: [], origins: [] },
  viewport: { width: 1440, height: 900 },
});
test.setTimeout(240_000);

const merge = (page: Page, from: string, into: string) =>
  page.evaluate(
    async (payload) =>
      (
        await fetch("/api/ledger/v1/people.merge", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        })
      ).status,
    { from, into }
  );

const snap = async (page: Page, name: string, path: (n: string) => string) => {
  for (const scheme of SCHEMES) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.screenshot({ path: path(`${name}-${scheme}.png`) });
  }
};

test("a linked person outside the team is named on every surface, never by their Slack id or Linear uuid", async ({
  page,
}, info) => {
  await signInWithTestOrg(page);
  await page.goto("/chains");
  await expect(
    page.getByRole("heading", { level: 1, name: "Chains", exact: true })
  ).toBeVisible({ timeout: LOADED });
  const run = Date.now().toString(36);
  const owen = `Owen ${run}`;
  const slackId = `U${run.toUpperCase()}`;
  const slack = `slack:user:T${run}:${slackId}`;
  const github = `github:user:og${run}`;
  const source = await createChainSource(page, { actor: "{$.by}" });
  await deliverChains(source, run, [
    { id: `GH-${run}`, title: `Tidy retries ${run}`, by: github },
    {
      id: `SL-${run}`,
      title: `Slack retries ${run}`,
      by: slack,
      actorName: owen,
    },
  ]);
  await expect(async () => {
    expect(await merge(page, github, slack)).toBe(200);
  }).toPass({ timeout: LOADED });

  const unnamed = `Unnamed reply ${run}`;
  const linear = `Linear only ${run}`;
  await deliverChains(source, `${run}b`, [
    { id: `NN-${run}`, title: unnamed, by: slack },
    { id: `LN-${run}`, title: linear, by: `linear:user:${LINEAR_ID}` },
  ]);

  const unnamedRow = page.getByRole("link", { name: new RegExp(unnamed) });
  const linearRow = page.getByRole("link", { name: new RegExp(linear) });
  await expect(async () => {
    await page.reload();
    await expect(unnamedRow).toBeVisible({ timeout: 5000 });
    await expect(linearRow).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: LOADED });
  const main = page.locator("main");
  await expect(unnamedRow.getByText("Owen", { exact: true })).toBeVisible();
  await expect(linearRow.getByText("Unknown", { exact: true })).toBeVisible();
  await expect(main.getByText(slackId)).toHaveCount(0);
  await expect(main.getByText(LINEAR_ID)).toHaveCount(0);
  await snap(page, "chains", (n) => info.outputPath(n));

  await unnamedRow.click();
  await expect(
    page.getByRole("heading", { level: 2, name: unnamed })
  ).toBeVisible({ timeout: 15_000 });
  await expect(main.getByText("Owen").first()).toBeVisible();
  await expect(page.getByText(slackId)).toHaveCount(0);
  await snap(page, "chain", (n) => info.outputPath(n));

  await page.goto("/");
  await expect(main.getByText(unnamed).first()).toBeVisible({
    timeout: LOADED,
  });
  await expect(main.getByText("Owen").first()).toBeVisible();
  await expect(main.getByText(slackId)).toHaveCount(0);
  await expect(main.getByText(LINEAR_ID)).toHaveCount(0);
  await snap(page, "log", (n) => info.outputPath(n));
});
