import { expect, type Page, test } from "@playwright/test";
import {
  connectSlack,
  ledger,
  SEED_TIMEOUT_MS,
  seedWith,
} from "../ledger/inbox-scenarios-seed";

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger" ||
    !process.env.E2E_SLACK_CONTROL_URL,
  "needs a live Ledger stack with the Slack fake (E2E_LEDGER_LIVE=1 E2E_SLACK_PORT)"
);
test.describe.configure({ mode: "serial" });
test.use({ viewport: { width: 1440, height: 900 } });

const SEED = "packages/ledger/tests/scenarios/seed/seed-deploys.ts";
const SHIPPED = /shipped/;
const DEPLOYED = /deployed to\s*production/;

let chainId = "";

const deployRows = (page: Page) => page.getByRole("main").getByText(DEPLOYED);

test.beforeAll(async ({ browser }, testInfo) => {
  testInfo.setTimeout(SEED_TIMEOUT_MS);
  const page = await browser.newPage();
  await connectSlack(page);
  const { sourceId } = await seedWith<{ sourceId: string }>(page, SEED, "cast");
  await page.goto(`/sources/${sourceId}`);
  await page.getByRole("button", { name: "Edit channels" }).click();
  await page.getByRole("option", { name: SHIPPED }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await seedWith(page, SEED, "play");
  await expect
    .poll(async () => {
      const { body } = await ledger<{
        items: readonly { item: { id: string } }[];
      }>(page, "work.list", { q: "Globex CSV export", limit: 10 });
      chainId = body.items[0]?.item.id ?? "";
      return chainId;
    })
    .not.toBe("");
  await page.close();
});

test("the bot's deploy thread lands as messages, replies and one production deploy", async ({
  page,
}) => {
  const { status, body } = await ledger<{
    items: readonly { type: string }[];
  }>(page, "events.search", { typePrefix: "slack.", limit: 50 });
  expect(status).toBe(200);
  const types = body.items.map(({ type }) => type);
  expect(types.filter((type) => type === "slack.message.posted")).toHaveLength(
    5
  );
  expect(
    types.filter((type) => type.startsWith("slack.deployment.")).toSorted()
  ).toEqual(["slack.deployment.started", "slack.deployment.succeeded"]);
  await page.goto("/log?range=month");
  await expect(deployRows(page)).toHaveCount(1);
  await expect(page.getByText("Running database migrations")).toBeVisible();
  await expect(page.getByText("Release notes posted")).toBeVisible();
});

test("the merged pull request's chain shows it live on production", async ({
  page,
}) => {
  await page.goto("/chains");
  await expect(page.getByText("Live on production")).toHaveCount(1);
  await page.goto(`/chains/${chainId}`);
  await expect(deployRows(page)).toHaveCount(1);
  await expect(page.getByText("2 events")).toBeVisible();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`deploy thread in the Log and on the chain, ${colorScheme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme });
    await page.addInitScript(
      (value) => localStorage.setItem("theme", value),
      colorScheme
    );
    await page.goto("/log?range=month");
    await expect(deployRows(page)).toHaveCount(1);
    await page.screenshot({
      path: info.outputPath(`log-deploy-${colorScheme}.png`),
      animations: "disabled",
    });
    await page.goto(`/chains/${chainId}`);
    await expect(deployRows(page)).toHaveCount(1);
    await page.screenshot({
      path: info.outputPath(`chain-deploy-${colorScheme}.png`),
      animations: "disabled",
    });
  });
}
