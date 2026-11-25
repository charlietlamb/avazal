import { expect, type Locator, type Page, test } from "@playwright/test";
import { CHAT_STATE, openChat, prepareChat, sidebarLink } from "../chat";
import { stackQuery } from "../support";

const SHOTS = process.env.E2E_SHOTS_DIR;
const CONVERSATION = /conversation=([^&]+)/;
const AGENT = "Scripted";
const PROMPT = "Can you find why CSV exports hang?";

interface Spot {
  readonly conversationId: string;
  readonly ids: readonly string[];
}

const api = <T>(page: Page, path: string, method = "GET", body?: unknown) =>
  page.evaluate(
    async ({ path, method, body }) => {
      const response = await fetch(path, {
        method,
        credentials: "include",
        headers: { "content-type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const text = await response.text();
      return (text === "" ? null : JSON.parse(text)) as T;
    },
    { path, method, body }
  );

const openGeneral = async (page: Page): Promise<Spot> => {
  await openChat(page);
  await sidebarLink(page, "general").click();
  await expect(page).toHaveURL(CONVERSATION);
  const rows = page.locator("article[data-message]");
  await expect(rows.last()).toBeVisible();
  const ids = await rows.evaluateAll((articles) =>
    articles.map((article) => article.getAttribute("data-message") ?? "")
  );
  const conversationId = decodeURIComponent(
    CONVERSATION.exec(page.url())?.[1] ?? ""
  );
  return { conversationId, ids: ids.slice(-2) };
};

const row = (page: Page, id: string) =>
  page.locator(`article[data-message="${id}"]`);

const pill = (scope: Locator) => scope.locator("[data-ambient-pill]");

const avazalRef = (conversationId: string, message: string) => ({
  ref: { _tag: "Avazal", id: conversationId, message, thread: null },
  key: `Avazal:${conversationId}@${message}`,
});

const insertLink = async (spot: Spot, from: string, to: string) => {
  const [owner] = await stackQuery<{ organization_id: string }>(
    "SELECT organization_id FROM chat_messages WHERE conversation_id = $1 AND external_id = $2",
    [spot.conversationId, from]
  );
  const source = avazalRef(spot.conversationId, from);
  const target = avazalRef(spot.conversationId, to);
  await stackQuery(
    `INSERT INTO brain_links (id, organization_id, from_key, to_key, from_ref, to_ref, kind, basis, policy_version, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, 'about', 'url', 1, now())`,
    [
      `blnk_e2e_${Date.now().toString(36)}_${from}`,
      owner?.organization_id,
      source.key,
      target.key,
      JSON.stringify(source.ref),
      JSON.stringify(target.ref),
    ]
  );
};

const shoot = async (target: Locator, name: string) => {
  if (SHOTS !== undefined) {
    await target.screenshot({ path: `${SHOTS}/${name}.png` });
  }
};

const startTriggerRun = async (page: Page, spot: Spot, messageId: string) => {
  const triggers = await api<{ id: string }[]>(page, "/v1/triggers");
  for (const { id } of triggers) {
    await api(page, `/v1/triggers/${id}`, "DELETE");
  }
  const keys = await api<{ id: string; mine: boolean }[]>(
    page,
    "/v1/agents/credentials"
  );
  for (const key of keys.filter(({ mine }) => mine)) {
    await api(page, `/v1/agents/credentials/${key.id}`, "DELETE");
  }
  const key = await api<{ id: string }>(
    page,
    "/v1/agents/credentials",
    "POST",
    {
      key: "fake_e2e_key_1234",
      shared: false,
    }
  );
  const agent = { credentialId: key.id, targetId: "demo" };
  const trigger = await api<{ id: string }>(page, "/v1/triggers", "POST", {
    name: "Export bugs",
    scope: "personal",
    when: [{ fieldId: "type", op: { _tag: "Is", values: ["bug"] } }],
    agent,
    prompt: "Find the cause.",
  });
  const run = await api<{ id: string }>(page, "/v1/agents/runs", "POST", {
    ...agent,
    prompt: PROMPT,
    source: {
      _tag: "ChatThread",
      conversationId: spot.conversationId,
      threadRootId: messageId,
      messageId,
      label: "general",
    },
    bound: false,
  });
  await stackQuery("UPDATE agent_runs SET trigger_id = $1 WHERE id = $2", [
    trigger.id,
    run.id,
  ]);
  return run.id;
};

test.use({ storageState: CHAT_STATE });
test.describe.configure({ mode: "serial", timeout: 120_000 });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

for (const theme of ["light", "dark"] as const) {
  test(`a linked message shows one pill and Unlink on hover removes it · ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    const spot = await openGeneral(page);
    const [first = "", second = ""] = spot.ids;
    await stackQuery("DELETE FROM brain_links WHERE id LIKE 'blnk_e2e_%'");
    await insertLink(spot, second, first);
    await page.reload();

    const linked = row(page, second);
    await expect(pill(linked)).toHaveCount(1);
    await expect(pill(linked)).toHaveAttribute("data-ambient-pill", "link");
    await expect(pill(row(page, first))).toHaveCount(0);
    const unlink = pill(linked).getByRole("button", { name: "Unlink" });
    await expect(unlink).toBeHidden();
    await shoot(linked, `link-${theme}`);

    await pill(linked).hover();
    await expect(unlink).toBeVisible();
    await shoot(linked, `link-hover-${theme}`);

    await unlink.click();
    await expect(pill(linked)).toHaveCount(0);
    await page.reload();
    await expect(row(page, second)).toBeVisible();
    await expect(pill(row(page, second))).toHaveCount(0);
  });
}

test("a trigger run takes the pill and moves running → done → failed live", async ({
  page,
}) => {
  const spot = await openGeneral(page);
  const [first = "", second = ""] = spot.ids;
  await stackQuery("DELETE FROM brain_links WHERE id LIKE 'blnk_e2e_%'");
  await insertLink(spot, second, first);
  const runId = await startTriggerRun(page, spot, second);
  await page.reload();

  const message = row(page, second);
  await expect(pill(message)).toHaveCount(1);
  await expect(pill(message)).toHaveAttribute("data-ambient-pill", "running");
  await expect(pill(message)).toHaveText(AGENT);
  await expect(message.locator("[data-run-card]")).toHaveCount(0);
  await shoot(message, "running");

  await api(page, `/v1/agents/runs/${runId}/answers`, "POST", {
    questionId: "q0",
    answer: "Yes",
  });
  await expect(pill(message)).toHaveAttribute("data-ambient-pill", "done");
  await expect(pill(message)).toHaveText(PROMPT);
  await shoot(message, "done");

  await api(page, `/v1/agents/runs/${runId}/messages`, "POST", {
    text: "[fail] retry the export",
    delivery: "queue",
  });
  await expect(pill(message)).toHaveAttribute("data-ambient-pill", "failed");
  await expect(pill(message)).toHaveText(AGENT);
  await shoot(message, "failed");

  await expect(pill(message).getByRole("link")).toHaveAttribute(
    "href",
    new RegExp(`/agents\\?run=${runId}`)
  );
});
