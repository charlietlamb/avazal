import { expect, type Page, test } from "@playwright/test";
import { stackQuery } from "../support";

const NAME = "Checkout bugs";
const BUG = { fieldId: "type", op: { _tag: "Is", values: ["bug"] } };

interface Message extends Record<string, unknown> {
  readonly conversation_id: string;
  readonly external_id: string;
  readonly organization_id: string;
}

interface Match {
  readonly excerpt: string;
  readonly message: { readonly id: string };
}

const createTrigger = (page: Page) =>
  page.evaluate(
    async ({ name, when }) => {
      const json = async <T>(path: string, init?: RequestInit) =>
        (await (
          await fetch(path, {
            credentials: "include",
            headers: { "content-type": "application/json" },
            ...init,
          })
        ).json()) as T;
      const triggers = await json<{ id: string }[]>("/v1/triggers");
      await Promise.all(
        triggers.map(({ id }) =>
          fetch(`/v1/triggers/${id}`, {
            method: "DELETE",
            credentials: "include",
          })
        )
      );
      const keys = await json<{ id: string; harness: string }[]>(
        "/v1/agents/connections"
      );
      const key =
        keys.find(({ harness }) => harness === "fake") ??
        (await json<{ id: string }>("/v1/agents/connections", {
          method: "POST",
          body: JSON.stringify({
            _tag: "PasteKey",
            key: "fake_e2e_key_1234",
            shared: false,
          }),
        }));
      const created = await json<{ id: string }>("/v1/triggers", {
        method: "POST",
        body: JSON.stringify({
          name,
          scope: "personal",
          when: { sources: [{ _tag: "Message", conditions: [when] }] },
          agent: { _tag: "Connected", connectionId: key.id, targetId: "demo" },
          prompt: "Find the cause and open a draft PR.",
        }),
      });
      return created.id;
    },
    { name: NAME, when: BUG }
  );

const label = (message: Message, type: string, source: string) =>
  stackQuery(
    `INSERT INTO ambient_labels (message_source, conversation_id, message_id, organization_id, type, type_p, source, policy_version, created_at)
     VALUES ('chat', $1, $2, $3, $4, 0.9, $5, 1, now())
     ON CONFLICT (message_source, conversation_id, message_id)
     DO UPDATE SET type = excluded.type, source = excluded.source, created_at = now()`,
    [
      message.conversation_id,
      message.external_id,
      message.organization_id,
      type,
      source,
    ]
  );

const seed = async (page: Page) => {
  await page.goto("/w/settings/triggers");
  const triggerId = await createTrigger(page);
  await stackQuery("DELETE FROM ambient_labels WHERE message_source = 'chat'");
  const [fallback, question, ...bugs] = await stackQuery<Message>(
    `SELECT m.organization_id, m.conversation_id, m.external_id
     FROM chat_messages m JOIN chat_conversations c ON c.id = m.conversation_id
     WHERE c.kind = 'channel' AND m.deleted_at IS NULL AND m.author_external_id IS NOT NULL
     ORDER BY m.sent_at DESC LIMIT 7`
  );
  if (!(fallback && question) || bugs.length < 5) {
    throw new Error("the e2e chat seed has fewer than seven channel messages");
  }
  await label(fallback, "bug", "fallback");
  await label(question, "question", "jev");
  for (const bug of bugs) {
    await label(bug, "bug", "jev");
    await stackQuery(
      `INSERT INTO trigger_matches (trigger_id, message_source, conversation_id, message_id, organization_id, created_at)
       VALUES ($1, 'chat', $2, $3, $4, now())`,
      [triggerId, bug.conversation_id, bug.external_id, bug.organization_id]
    );
  }
  return { bugs, triggerId };
};

const idsOf = (matches: readonly Match[]) =>
  matches.map(({ message }) => message.id).sort();

const pastMatches = (page: Page, body: object) =>
  page.evaluate(
    async (payload) =>
      (await (
        await fetch("/v1/triggers/matches", {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        })
      ).json()) as Match[],
    body
  );

test("a draft matches labelled messages and never fallback labels", async ({
  page,
}) => {
  const { bugs, triggerId } = await seed(page);
  const draft = await pastMatches(page, { when: [BUG] });
  const saved = await pastMatches(page, { triggerId, when: [BUG] });
  expect(draft.length).toBeGreaterThan(0);
  expect(idsOf(draft)).toEqual(idsOf(saved));
  for (const id of idsOf(draft)) {
    expect(bugs.map(({ external_id }) => external_id)).toContain(id);
  }
});

for (const theme of ["light", "dark"] as const) {
  test(`the editor lists past matches and Not a match removes one · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    const { triggerId } = await seed(page);
    const matches = await pastMatches(page, { triggerId, when: [BUG] });
    const [match] = matches;
    if (!match) {
      throw new Error("the saved trigger has no past matches");
    }

    await page.goto(`/w/settings/triggers/${triggerId}?detailed=true`);
    const table = page.locator('[data-design="trigger-matches"]');
    const rows = table.locator('[data-design="past-match"]');
    const row = rows.filter({ hasText: match.excerpt.slice(0, 24) });
    await expect(table.getByText("Past matches").first()).toBeVisible();
    await expect(rows).toHaveCount(matches.length);
    await row.hover();
    await expect(
      row.getByRole("button", { name: "Not a match" })
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`past-matches-${theme}.png`),
    });

    const saved = page.waitForResponse(
      (response) =>
        response.url().endsWith(`/v1/triggers/${triggerId}/misses`) &&
        response.request().method() === "POST"
    );
    await row.getByRole("button", { name: "Not a match" }).click();
    await expect(rows).toHaveCount(matches.length - 1);
    expect((await saved).ok()).toBe(true);
    await expect(row).toHaveCount(0);
    await page.reload();
    await expect(rows).toHaveCount(matches.length - 1);

    const feedback = await stackQuery<{ count: string }>(
      "SELECT count(*)::text AS count FROM ambient_feedback WHERE trigger_id = $1 AND kind = 'not_a_match' AND message_id = $2",
      [triggerId, match.message.id]
    );
    expect(feedback[0]?.count).toBe("1");
  });
}
