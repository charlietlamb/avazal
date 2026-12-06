import { expect, type Page, test } from "@playwright/test";
import {
  type BoardAsks,
  ledger,
  seedBoard,
} from "../ledger/inbox-scenarios-seed";

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger" ||
    !process.env.E2E_SLACK_CONTROL_URL,
  "needs a live Ledger stack with the Slack fake (E2E_LEDGER_LIVE=1 E2E_SLACK_PORT)"
);
test.describe.configure({ mode: "serial" });

const SEED_TIMEOUT_MS = 360_000;

interface Item {
  readonly ask: string;
  readonly stage: string;
  readonly shownAs?: string;
  readonly cause?: {
    readonly _tag: string;
    readonly by?: string;
    readonly news?: string;
    readonly from?: { readonly key: string };
  };
  readonly chain?: { readonly key: string };
  readonly exit?: string;
  readonly openUrl?: string;
}

const group = async (page: Page, name: string) =>
  (
    await ledger<{ items: readonly Item[] }>(page, "inbox.list", {
      group: name,
      limit: 50,
    })
  ).body.items;

let asks: BoardAsks;

test.beforeAll(async ({ browser }, testInfo) => {
  testInfo.setTimeout(SEED_TIMEOUT_MS);
  const page = await browser.newPage();
  asks = await seedBoard(page);
  await page.close();
});

test("Needs you lists the board's asks in priority order with their causes and chains", async ({
  page,
}) => {
  const items = await group(page, "needsYou");
  expect(
    items.map(({ ask, shownAs, chain, cause }) => ({
      ask,
      shownAs,
      chain: chain?.key,
      cause: cause?._tag,
    }))
  ).toEqual([
    { ask: asks.review, shownAs: "decide", chain: "ENG-412", cause: "asked" },
    { ask: asks.globex, shownAs: "tell", chain: "ENG-409", cause: "finished" },
    { ask: asks.acme, shownAs: "reply", chain: "ENG-412", cause: "asked" },
    { ask: asks.eu, shownAs: "reply", chain: undefined, cause: "unlinked" },
  ]);
  const byAsk = new Map(items.map((item) => [item.ask, item]));
  expect(byAsk.get(asks.globex)?.cause?.news).toBe("live");
  expect(byAsk.get(asks.eu)?.cause?.from?.key).toBe("ENG-409");
  expect(byAsk.get(asks.review)?.exit).toBe("review");
  expect(byAsk.get(asks.review)?.openUrl).toContain("/pull/1192");
});

test("Waiting holds the answered Halcyon ask and the counts agree", async ({
  page,
}) => {
  const waiting = await group(page, "waiting");
  expect(waiting.map(({ ask, chain }) => ({ ask, chain: chain?.key }))).toEqual(
    [{ ask: asks.halcyon, chain: "ENG-415" }]
  );
  const counts = await ledger(page, "inbox.counts");
  expect(counts.body).toEqual({ needsYou: 4, waiting: 1 });
});

test("a teammate's answer moves Northwind to Done, readable with its cause and no exit", async ({
  page,
}) => {
  const done = await group(page, "done");
  expect(done.map(({ ask }) => ask)).toContain(asks.northwind);
  const detail = await ledger<{ item: Item }>(page, "inbox.get", {
    ask: asks.northwind,
  });
  expect(detail.status).toBe(200);
  expect(detail.body.item).toMatchObject({
    stage: "done",
    cause: { _tag: "resolved", by: "teammate" },
  });
  expect(detail.body.item.exit).toBeUndefined();
});
