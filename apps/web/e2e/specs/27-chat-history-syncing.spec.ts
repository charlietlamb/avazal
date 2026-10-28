import { execFileSync } from "node:child_process";
import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE, openChat, prepareChat, sidebarLink } from "../chat";

const CHANNEL = "general";
const SYNCING = /^Loading history/;
const CONVERSATION_URL = /conversation=/;
const DESIGN = "chcv_c0design";
const DESIGN_START = "This is the very beginning of #design";
const PROGRESS_PX = 38;
const LANDS_MS = 30_000;
const START = `This is the very beginning of #${CHANNEL}`;

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

const sql = (statement: string) =>
  execFileSync("psql", [process.env.DATABASE_URL ?? "", "-qAtc", statement], {
    encoding: "utf8",
  }).trim();

const markBackfill = (conversationId: string, pending: boolean) =>
  sql(
    `insert into chat_sync_states (workspace_id, resource, organization_id, backfill_page_token, backfill_completed_at, updated_at)
     select workspace_id, 'conversation:' || id, organization_id, ${pending ? "'1700000000.000100'" : "null"}, ${pending ? "null" : "now()"}, now()
     from chat_conversations where id = '${conversationId}'
     on conflict (workspace_id, resource) do update set
       backfill_page_token = excluded.backfill_page_token,
       backfill_completed_at = excluded.backfill_completed_at`
  );

const openChannel = async (page: Page) => {
  await openChat(page);
  await sidebarLink(page, CHANNEL).click();
  await expect(page).toHaveURL(CONVERSATION_URL);
  return new URL(page.url()).searchParams.get("conversation") ?? "";
};

const stream = (page: Page) => page.locator("section .overflow-y-auto").first();

test("the syncing row holds the top of the stream and stored messages show under it", async ({
  page,
}) => {
  await page.goto(`/dev/chat?state=backfilling&conversation=${DESIGN}`);
  const edge = stream(page).locator("[data-history-edge]");
  await expect(edge.getByText(SYNCING)).toBeVisible();
  expect((await edge.locator("output").boundingBox())?.height).toBe(
    PROGRESS_PX
  );
  await expect(
    edge.getByRole("button", { name: "Load earlier messages" })
  ).toBeVisible();
  await expect(stream(page).getByRole("article").first()).toBeVisible();
  await expect(stream(page).getByText(DESIGN_START)).toHaveCount(0);
  await page.goto(`/dev/chat?state=design&conversation=${DESIGN}`);
  await expect(stream(page).getByText(DESIGN_START)).toBeVisible();
  await expect(edge.getByText(SYNCING)).toHaveCount(0);
});

test("opening a channel with history left to fetch asks for it and lands on the start of history", async ({
  page,
}) => {
  const conversationId = await openChannel(page);
  await expect(stream(page).getByText(START)).toBeVisible();
  markBackfill(conversationId, true);
  await page.reload();
  await expect(stream(page).getByRole("article").first()).toBeVisible();
  await expect(stream(page).getByText(START)).toBeVisible({
    timeout: LANDS_MS,
  });
  expect(
    sql(
      `select backfill_completed_at is not null from chat_sync_states where resource = 'conversation:${conversationId}'`
    )
  ).toBe("t");
});
