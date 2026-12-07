import { expect, type Page, test } from "@playwright/test";
import { createChainSource, deliverChains } from "../ledger/support/chain-seed";
import { signInWithTestOrg } from "../support";

const LOADED = 60_000;
const OPENED = /\/chains\/wrk_[a-z0-9]+$/;
const LINKS = 51;
const SLOW_MS = 4000;

test.skip(
  !process.env.VITE_LEDGER_API_URL,
  "needs a stack started with VITE_LEDGER_API_URL"
);
test.use({ storageState: { cookies: [], origins: [] } });
test.setTimeout(180_000);

const post = async <A>(page: Page, operation: string, data: object) => {
  const response = await page.request.post(`/api/ledger/v1/${operation}`, {
    data,
  });
  expect(response.status()).toBeLessThan(300);
  return (await response.json()) as A;
};

const seededRow = async (page: Page, run: string) => {
  await signInWithTestOrg(page);
  await page.goto("/chains");
  await expect(
    page.getByRole("heading", { level: 1, name: "Chains", exact: true })
  ).toBeVisible({ timeout: LOADED });
  const title = `Open me ${run}`;
  await deliverChains(await createChainSource(page), run, [
    { id: `ENG-${run}`, title, by: run },
  ]);
  const row = page.getByRole("link", { name: new RegExp(title) });
  await expect(async () => {
    await page.reload();
    await expect(row).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: LOADED });
  await expect(row).toHaveAttribute("href", OPENED);
  return { row, title };
};

const openedFrom = async (page: Page, row: ReturnType<Page["getByRole"]>) => {
  await row.click();
  await expect(page).toHaveURL(OPENED);
};

test("a chain whose event holds more links than one writer may send opens from the list", async ({
  page,
}) => {
  const run = Date.now().toString(36);
  const { row, title } = await seededRow(page, run);
  const chainId = (await row.getAttribute("href"))?.split("/").at(-1) ?? "";
  const { events } = await post<{ events: readonly { id: string }[] }>(
    page,
    "work.get",
    { ref: chainId, format: "concise" }
  );
  const from = events[0]?.id ?? "";
  for (let n = 0; n < LINKS; n += 1) {
    await post(page, "links.decide", {
      from,
      to: `linear:LINK-${run}-${n}`,
      rel: "discusses",
      decision: "confirm",
    });
  }
  await page.reload();
  await openedFrom(page, row);
  await expect(
    page.getByRole("heading", { level: 2, name: title })
  ).toBeVisible({ timeout: 15_000 });
});

test("a slow chain shows its loading state instead of a dead click", async ({
  page,
}) => {
  const { row, title } = await seededRow(
    page,
    `slow${Date.now().toString(36)}`
  );
  await page.route("**/api/ledger/v1/work.get", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, SLOW_MS));
    await route.continue();
  });
  await openedFrom(page, row);
  await expect(
    page.getByRole("status", { name: "Loading chain" })
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: title })
  ).toBeVisible({ timeout: 15_000 });
});
