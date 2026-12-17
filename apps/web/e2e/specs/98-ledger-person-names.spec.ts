import { writeFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import { createChainSource, deliverChains } from "../ledger/support/chain-seed";
import { signInWithTestOrg, stackQuery } from "../support";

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

const SEED_ASK = `with s as (select nextval('ledger.seq')::int as seq),
viewer as (
  insert into ledger.identities (org_id, actor, person_id, tier, confidence, applied, seq)
  select $1, $2, $3, 'verified', 1, true, seq from s
),
asked as (
  insert into ledger.asks (org_id, id, root, addressee, asker, kind, reason, first_event_id, last_event_id, last_asked_at, seq)
  select $1, $4, e.subject, $2, e.actor, 'reply', 'mention', e.id, e.id, now(), s.seq
  from ledger.events e, s where e.org_id = $1 and e.id = $5
)
update ledger.watermarks set seq = greatest(seq, (select seq from s)) where org_id = $1`;

const ledgerCall = (page: Page, operation: string, payload: unknown) =>
  page.evaluate(
    async ({ operation, payload }) =>
      (
        await fetch(`/api/ledger/v1/${operation}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        })
      ).json(),
    { operation, payload }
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

  await page.goto("/log");
  await expect(main.getByText(unnamed).first()).toBeVisible({
    timeout: LOADED,
  });
  await expect(main.getByText("Owen").first()).toBeVisible();
  await expect(main.getByText(slackId)).toHaveCount(0);
  await expect(main.getByText(LINEAR_ID)).toHaveCount(0);
  await snap(page, "log", (n) => info.outputPath(n));

  const settings = await ledgerCall(page, "settings.get", {});
  const [event] = await stackQuery<{ id: string; subject: string }>(
    "select id, subject from ledger.events where org_id = $1 and actor = $2 order by occurred_at desc limit 1",
    [settings.id, slack]
  );
  const viewer = `github:user:me${run}`;
  const askId = `ask_${Date.now().toString().padStart(26, "0")}`;
  await stackQuery(SEED_ASK, [
    settings.id,
    viewer,
    settings.person,
    askId,
    event?.id,
  ]);

  const inbox = await ledgerCall(page, "inbox.list", {
    group: "needsYou",
    limit: 25,
  });
  const listed = inbox.items.find(
    (item: { ask: string }) => item.ask === askId
  );
  expect(listed?.asker).toMatchObject({ actor: slack, name: owen });

  const work = await ledgerCall(page, "work.get", { ref: event?.subject });
  const waiting = work.waiting.find(
    (row: { ask: string }) => row.ask === askId
  );
  expect(waiting?.asker).toMatchObject({ actor: slack, name: owen });
  expect(waiting?.addressee).toMatchObject({
    actor: viewer,
    name: `me${run}`,
  });

  const { secret } = await ledgerCall(page, "keys.create", {
    name: `Names ${run}`,
    scopes: ["ledger:read"],
  });
  const tool = await fetch(`${process.env.LEDGER_API_URL}/mcp`, {
    method: "POST",
    headers: {
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${secret}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "inbox_list",
        arguments: { group: "needsYou", limit: 25 },
      },
    }),
  }).then((response) => response.json());
  const mcpInbox = JSON.parse(tool.result.content[0].text);
  const mcpListed = mcpInbox.items.find(
    (item: { ask: string }) => item.ask === askId
  );
  expect(mcpListed?.asker).toMatchObject({ actor: slack, name: owen });
  await writeFile(
    info.outputPath("ask-names.json"),
    JSON.stringify(
      {
        rest: listed?.asker,
        waiting: { asker: waiting?.asker, addressee: waiting?.addressee },
        mcp: mcpListed?.asker,
      },
      null,
      2
    )
  );
});
