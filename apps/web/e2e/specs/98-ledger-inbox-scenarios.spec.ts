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
