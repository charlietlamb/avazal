import { expect, type Page, test } from "@playwright/test";
import { ledger, type Seeded, seedBoard } from "../ledger/inbox-scenarios-seed";

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger" ||
    !process.env.E2E_SLACK_CONTROL_URL,
  "needs a live Ledger stack with the Slack fake (E2E_LEDGER_LIVE=1 E2E_SLACK_PORT)"
);
test.describe.configure({ mode: "serial" });

const SEED_TIMEOUT_MS = 360_000;
const DERIVE_MS = 20_000;
const TICKET = "linear:ENG-409";
const ACME = /Acme says their webhook retries back off forever/;
const REMOVE = /from this chain$/;
const RAW_MENTION = /<@U/;

interface Work {
  readonly events: readonly { readonly id: string }[];
  readonly item: { readonly id: string };
}

let seeded: Seeded;
let acme: string;

const work = async (page: Page, ref: string) =>
  (await ledger<Work>(page, "work.get", { ref, format: "concise" })).body;

const decide = (page: Page, decision: string) =>
  ledger<{ outcome: { _tag: string } }>(page, "links.decide", {
    from: acme,
    to: TICKET,
    rel: "discusses",
    decision,
  });

const linkedByYou = (page: Page) =>
  page.locator("section", { has: page.getByText("Linked by you") });

const openChain = async (page: Page) => {
  const chain = await work(page, TICKET);
  await page.goto(`/chains/${chain.item.id}`);
  await expect(page.locator("main h1").first()).toBeVisible();
};

const holds = async (page: Page, linked: boolean) =>
  expect(async () => {
    const chain = await work(page, TICKET);
    expect(chain.events.some(({ id }) => id === acme)).toBe(linked);
  }).toPass({ timeout: DERIVE_MS });

test.beforeAll(async ({ browser }, testInfo) => {
  testInfo.setTimeout(SEED_TIMEOUT_MS);
  const page = await browser.newPage();
  seeded = await seedBoard(page);
  const detail = await ledger<{ thread: readonly { id: string }[] }>(
    page,
    "inbox.get",
    { ask: seeded.asks.acme }
  );
  acme = detail.body.thread[0]?.id ?? "";
  await page.close();
});

test("a wrong link joins the chain and a repeated decision is skipped", async ({
  page,
}) => {
  expect(acme).not.toBe("");
  expect((await decide(page, "confirm")).body.outcome._tag).toBe("logged");
  expect((await decide(page, "confirm")).body.outcome._tag).toBe("skipped");
  await holds(page, true);
});

for (const scheme of ["light", "dark"] as const) {
  test(`the chain lists the link under Linked by you, ${scheme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: 1440, height: 900 });
    await openChain(page);
    const section = linkedByYou(page);
    await expect(section.getByText(ACME)).toBeVisible();
    await expect(page.getByText(RAW_MENTION)).toHaveCount(0);
    await section.getByText(ACME).hover();
    await page.evaluate(() => document.fonts.ready);
    await section.screenshot({ path: info.outputPath(`linked-${scheme}.png`) });
  });
}

test("unlink, undo and unlink again, and the rejection survives a reload", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openChain(page);
  const section = linkedByYou(page);
  await section.getByText(ACME).hover();
  await section.getByRole("button", { name: REMOVE }).click();
  const toast = page.getByText("Removed from this chain");
  await expect(toast).toBeVisible();
  await page.screenshot({ path: info.outputPath("unlinked-toast.png") });
  await expect(linkedByYou(page)).toHaveCount(0, { timeout: DERIVE_MS });
  await holds(page, false);
  await page.getByRole("button", { name: "Undo" }).click();
  await holds(page, true);
  await expect(linkedByYou(page).getByText(ACME)).toBeVisible({
    timeout: DERIVE_MS,
  });
  await linkedByYou(page).getByText(ACME).hover();
  await linkedByYou(page).getByRole("button", { name: REMOVE }).click();
  await holds(page, false);
  expect((await decide(page, "reject")).body.outcome._tag).toBe("skipped");
  await page.reload();
  await expect(page.locator("main h1").first()).toBeVisible();
  await expect(linkedByYou(page)).toHaveCount(0);
  await expect(page.getByText(ACME)).toHaveCount(0);
  const home = await work(page, "linear:ENG-412");
  expect(home.events.some(({ id }) => id === acme)).toBe(true);
});
