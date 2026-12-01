import { RUN_HEADER } from "@avazal/schema/public/agent-authentication";
import { expect, type Page, test } from "@playwright/test";
import { ensureFakeKey } from "../agents";
import { CHAT_STATE, prepareChat } from "../chat";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "../slack";
import { stackQuery } from "../support";
import { clearTriggers } from "../trigger-seed";

interface SidebarPage {
  readonly rows: readonly {
    readonly conversation: { readonly externalId: string; readonly id: string };
  }[];
}

interface TriggerRun extends Record<string, unknown> {
  readonly deliveries: unknown;
  readonly id: string;
  readonly state: string;
}

type Condition = Readonly<Record<string, unknown>>;

const PARTNER_CHANNEL = "C0PARTNER";
const PARTNER = "U0PARTNER";
const DEPLOY_BOT = "U0DEPLOY";
const LABELLER_TRIGGER_CACHE_MS = 31_000;
const TOPICS = ["refunds", "checkout", "invoices", "onboarding"] as const;

const about = (text: string): Condition => ({
  fieldId: "about",
  op: { _tag: "Contains", text },
});
const from = (...values: string[]): Condition => ({
  fieldId: "from",
  op: { _tag: "Is", values },
});

let workspaceId = "";
let generalId = "";
const ids: Record<string, string> = {};

const runsOf = (name: string) =>
  stackQuery<TriggerRun>(
    "SELECT id, state, deliveries FROM agent_runs WHERE trigger_id = $1 ORDER BY created_at",
    [ids[name]]
  );

const runCount = (name: string) =>
  expect.poll(async () => (await runsOf(name)).length, {
    timeout: SYNC_TIMEOUT_MS,
  });

const post = (text: string, extra: Record<string, unknown> = {}) =>
  slackControl<{ readonly ts: string }>("/post", {
    channel: SLACK.general,
    text,
    user: SLACK.bob,
    ...extra,
  });

const createTriggers = async (page: Page) => {
  const keys = (await (
    await page.request.get("/v1/agents/connections")
  ).json()) as {
    readonly harness: string;
    readonly id: string;
  }[];
  const connectionId = keys.find(({ harness }) => harness === "fake")?.id;
  const create = async (
    name: string,
    conditions: readonly Condition[],
    prompt: string,
    routes?: readonly unknown[]
  ) => {
    const response = await page.request.post("/v1/triggers", {
      data: {
        name,
        scope: "personal",
        when: { _tag: "Message", conditions },
        agent: { _tag: "Connected", connectionId, targetId: "demo" },
        prompt,
        ...(routes === undefined ? {} : { routes }),
      },
    });
    expect(response.status(), await response.text()).toBe(201);
    ids[name] = ((await response.json()) as { readonly id: string }).id;
  };
  const draftHere = [
    { _tag: "Channel", conversationId: generalId, mode: "draft" },
  ];
  await create("Export", [about("export")], "Is the export fixed yet?");
  await create("Customers", [from("external")], "Summarise the partner ask.");
  for (const topic of TOPICS) {
    await create(`Topic ${topic}`, [about(topic)], `Look into ${topic}.`);
  }
  await create(
    "Deploys",
    [from(`member:${DEPLOY_BOT}`), about("deploy failed")],
    "Find why the deploy failed."
  );
  await create(
    "Pricing one",
    [about("pricing")],
    "Should I draft a reply?",
    draftHere
  );
  await create(
    "Pricing two",
    [about("pricing")],
    "Should I draft a fix?",
    draftHere
  );
};

test.use({ storageState: CHAT_STATE });
test.describe.configure({ mode: "serial", timeout: 240_000 });

test.beforeAll(async ({ browser }) => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  test.setTimeout(240_000);
  await disconnectSlack(browser);
  await prepareChat(browser);
  await slackControl("/user", {
    id: PARTNER,
    name: "pat",
    realName: "Pat Partner",
    team: "T0PARTNER",
  });
  await slackControl("/join", { channel: PARTNER_CHANNEL, user: PARTNER });
  await slackControl("/user", {
    id: DEPLOY_BOT,
    name: "deploybot",
    realName: "Deploy Bot",
    isBot: true,
  });
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  workspaceId = await slackWorkspaceId(page);
  const imported = await page.request.put(
    `/v1/chat/workspaces/${workspaceId}/import`,
    { data: { mode: "all" } }
  );
  expect(imported.status()).toBeLessThan(300);
  await expect(async () => {
    const response = await page.request.get(
      `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`
    );
    const sidebar: SidebarPage = await response.json();
    const idOf = (external: string) =>
      sidebar.rows.find(
        ({ conversation }) => conversation.externalId === external
      )?.conversation.id ?? "";
    generalId = idOf(SLACK.general);
    expect(generalId).not.toBe("");
    expect(idOf(PARTNER_CHANNEL)).not.toBe("");
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await page.goto("/settings/triggers");
  await clearTriggers(page);
  await ensureFakeKey(page);
  await createTriggers(page);
  await page.waitForTimeout(LABELLER_TRIGGER_CACHE_MS);
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

test("a thread reply reaches the waiting run, and starts a new one once it ends", async ({
  page,
}) => {
  const root = await post("The export button is broken for CSV files");
  await runCount("Export").toBe(1);
  const [first] = await runsOf("Export");
  await expect
    .poll(async () => (await runsOf("Export"))[0]?.state, {
      timeout: SYNC_TIMEOUT_MS,
    })
    .toBe("needs_input");

  await post("The export button is fixed now", { threadTs: root.ts });
  await expect
    .poll(
      async () =>
        JSON.stringify(
          await (await page.request.get(`/v1/agents/runs/${first?.id}`)).json()
        ),
      { timeout: SYNC_TIMEOUT_MS }
    )
    .toContain("The export button is fixed now");
  expect(await runsOf("Export")).toHaveLength(1);

  const cancelled = await page.request.post(
    `/v1/agents/runs/${first?.id}/cancel`
  );
  expect(cancelled.status(), await cancelled.text()).toBeLessThan(300);
  await post("Export is done, closing this out", { threadTs: root.ts });
  await runCount("Export").toBe(2);
});

test("a Slack Connect partner's message fires a from: customers rule", async () => {
  await slackControl("/post", {
    channel: PARTNER_CHANNEL,
    user: PARTNER,
    text: "Could you send us the renewal quote by Friday",
  });
  await runCount("Customers").toBe(1);
});

test("four topic rules on one message are all judged and all fire", async () => {
  await post(
    "Refunds, checkout, invoices and onboarding all broke after the release"
  );
  for (const topic of TOPICS) {
    await runCount(`Topic ${topic}`).toBe(1);
  }
});

test("the deploy bot saying deploy failed fires its rule", async () => {
  await post("Deploy failed on main: migration timed out", {
    user: DEPLOY_BOT,
    extra: { bot_id: "B0DEPLOY", app_id: "A0DEPLOY" },
  });
  await runCount("Deploys").toBe(1);
});

test("two trigger drafts in one channel both survive", async ({ page }) => {
  await post("The pricing page shows the wrong currency");
  const pricing = ["Pricing one", "Pricing two"] as const;
  for (const name of pricing) {
    await expect
      .poll(async () => (await runsOf(name))[0]?.state, {
        timeout: SYNC_TIMEOUT_MS,
      })
      .toBe("needs_input");
  }
  const key = await page.request.post("/v1/agents/keys", {
    data: { name: `Pricing ${Date.now()}`, scopes: ["tasks:read"] },
  });
  expect(key.status(), await key.text()).toBeLessThan(300);
  const { secret } = (await key.json()) as { readonly secret: string };
  for (const name of pricing) {
    const [run] = await runsOf(name);
    const reported = await page.request.post("/v1/runs.update", {
      headers: { "x-api-key": secret, [RUN_HEADER]: run?.id ?? "" },
      data: { summary: `${name} report`, status: "done", outcomes: [] },
    });
    expect(reported.status(), await reported.text()).toBe(200);
    const answered = await page.request.post(
      `/v1/agents/runs/${run?.id}/answers`,
      { data: { questionId: "q0", answer: "No" } }
    );
    expect(answered.status()).toBeLessThan(300);
  }
  for (const name of pricing) {
    await expect
      .poll(async () => JSON.stringify((await runsOf(name))[0]?.deliveries), {
        timeout: SYNC_TIMEOUT_MS,
      })
      .toContain('"ok":true');
  }
  const response = await page.request.get(
    `/v1/chat/drafts?workspaceId=${workspaceId}`
  );
  const { drafts } = (await response.json()) as {
    readonly drafts: readonly {
      readonly content: unknown;
      readonly conversationId: string;
      readonly source: string;
    }[];
  };
  const content = JSON.stringify(
    drafts.find(
      ({ conversationId, source }) =>
        conversationId === generalId && source === "assistant"
    )?.content
  );
  for (const name of pricing) {
    expect(content).toContain(`${name} report`);
  }
});
