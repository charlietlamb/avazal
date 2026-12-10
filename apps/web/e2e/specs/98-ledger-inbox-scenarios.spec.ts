import { expect, type Page, test } from "@playwright/test";
import {
  ledger,
  type Row,
  SEED_TIMEOUT_MS,
  type Seeded,
  seedBoard,
} from "../ledger/inbox-scenarios-seed";

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger" ||
    !process.env.E2E_SLACK_CONTROL_URL,
  "needs a live Ledger stack with the Slack fake (E2E_LEDGER_LIVE=1 E2E_SLACK_PORT)"
);
test.describe.configure({ mode: "serial" });
test.use({ timezoneId: "UTC" });

const GROUPS = ["needsYou", "waiting", "done"] as const;

interface Item {
  readonly action?: Row["action"];
  readonly ask: string;
  readonly cause?: {
    readonly _tag: string;
    readonly by?: string;
    readonly event?: { readonly occurredAt: string };
  };
  readonly chain?: { readonly key: string };
  readonly exit?: string;
  readonly reason?: Row["reason"];
  readonly shownAs?: string;
  readonly stage: string;
}

const rowOf = ({ action, ask, shownAs, chain, cause, reason }: Item): Row => ({
  action,
  reason,
  ask,
  shownAs,
  chain: chain?.key,
  cause: cause?._tag,
});

const group = async (page: Page, name: string) =>
  (
    await ledger<{ items: readonly Item[] }>(page, "inbox.list", {
      group: name,
      limit: 50,
    })
  ).body.items;

let seeded: Seeded;

test.beforeAll(async ({ browser }, testInfo) => {
  testInfo.setTimeout(SEED_TIMEOUT_MS);
  const page = await browser.newPage();
  seeded = await seedBoard(page);
  await page.close();
});

test("the board's raw events read back as the catalogue expects", async ({
  page,
}) => {
  for (const name of GROUPS) {
    const items = await group(page, name);
    expect(items.map(rowOf), name).toMatchObject([...seeded.expected[name]]);
  }
  const acme = await ledger<{ item: Item }>(page, "inbox.get", {
    ask: seeded.asks.acme,
  });
  expect(acme.status).toBe(200);
  expect(acme.body.item).toMatchObject({
    stage: "needsYou",
    shownAs: "reply",
    chain: { key: "ENG-412" },
  });
});

test("counts agree with the listed groups", async ({ page }) => {
  const [needsYou, waiting] = await Promise.all(
    ["needsYou", "waiting"].map((name) => group(page, name))
  );
  const counts = await ledger(page, "inbox.counts");
  expect(counts.body).toMatchObject({
    needsYou: needsYou?.length,
    waiting: waiting?.length,
  });
});

test("Decide on #1192 opens the review on GitHub", async ({ page }) => {
  const detail = await ledger<{ item: Item & { openUrl?: string } }>(
    page,
    "inbox.get",
    { ask: seeded.asks.review }
  );
  expect(detail.body.item).toMatchObject({
    stage: "needsYou",
    shownAs: "decide",
    exit: "review",
  });
  expect(detail.body.item.openUrl).toContain("/pull/1192");
});

const PHRASES = [
  "asked you to review #1192",
  "#1187 is live, tell Maya",
  "ENG-427 fixed, rolling out, tell Ines",
  "ENG-430 won't ship, tell Priya",
  "ENG-424 reopened, tell Maya",
  "No longer linked to ENG-409",
  "Waiting on ENG-415",
  /^Globex says the CSV export drops every row past 10k\./,
];

const SLACK_ID = /\bU07[A-Z]+\b/;
const MENTION = /^@Charlie$/;

for (const scheme of ["light", "dark"] as const) {
  test(`the Inbox page shows the board, ${scheme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: 1440, height: 900 });
    const { body } = await ledger<{ item: Item }>(page, "inbox.get", {
      ask: seeded.asks.northwind,
    });
    const resolvedAt = body.item.cause?.event?.occurredAt;
    if (resolvedAt === undefined) {
      throw new Error("Northwind must have a recorded resolution");
    }
    await page.clock.setFixedTime(new Date(resolvedAt));
    await page.goto("/inbox");
    const tier = (heading: string) =>
      page
        .locator("section")
        .filter({
          has: page.getByRole("heading", { name: heading, exact: true }),
        })
        .last();
    const now = tier("Now");
    await expect(now.getByText("is blocked on your reply")).toBeVisible();
    await expect(now.getByText("requested changes on #1217")).toBeVisible();
    await expect(now.getByText("Urgent · Assigned to you")).toBeVisible();
    await expect(
      tier("Next").getByText("In progress · Assigned to you")
    ).toBeVisible();
    const waiting = page.getByText("Waiting on ENG-415");
    await expect(waiting).toBeHidden();
    const later = page.getByRole("button", { name: "Later" });
    await expect(later).toHaveAttribute("aria-expanded", "false");
    const cleared = page.getByRole("button", { name: "Cleared today" });
    await expect(cleared).toHaveAttribute("aria-expanded", "false");
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: info.outputPath(`sidebar-${scheme}.png`) });
    await later.click();
    await expect(later).toHaveAttribute("aria-expanded", "true");
    await expect(waiting).toBeVisible();
    await expect(page.getByText("#1213 is open")).toHaveCount(0);
    for (const phrase of PHRASES) {
      await expect(page.getByText(phrase).first()).toBeVisible();
    }
    await expect(page.getByText(SLACK_ID)).toHaveCount(0);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: info.outputPath(`inbox-${scheme}.png`) });
    await waiting.click();
    await expect(tier("Later").locator('a[aria-current="page"]')).toBeVisible();
    await later.click();
    await expect(later).toHaveAttribute("aria-expanded", "false");
    await expect(tier("Later").getByRole("link")).toHaveCount(0);
    await page.goto(`/inbox?open=${seeded.asks.globex}`);
    await expect(page.locator("main h1").first()).toBeVisible();
    await expect(page.getByText(MENTION).first()).toBeVisible();
    await expect(page.getByText(SLACK_ID)).toHaveCount(0);
    await page.screenshot({ path: info.outputPath(`globex-${scheme}.png`) });
  });
}

test("a teammate's answer moves Northwind to Done, readable with its cause and no exit", async ({
  page,
}) => {
  const detail = await ledger<{ item: Item }>(page, "inbox.get", {
    ask: seeded.asks.northwind,
  });
  expect(detail.status).toBe(200);
  expect(detail.body.item).toMatchObject({
    stage: "done",
    cause: { _tag: "resolved", by: "teammate" },
  });
  expect(detail.body.item.exit).toBeUndefined();
});
