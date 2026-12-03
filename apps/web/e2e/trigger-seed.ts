import type { Locator, Page } from "@playwright/test";
import { stackQuery } from "./support";

const BUG_TRIAGE = "Bug triage";
export const ESCALATIONS = "Customer escalations";
const CATCH_UP = "Morning catch-up";
const DM_QUESTIONS = "Questions in my DMs";

const FAILED_MESSAGE = "Checkout is down for all our EU users [fail]";
export const DONE_MESSAGE = "Users stuck in an SSO login loop";

interface Channel extends Record<string, unknown> {
  readonly conversation_id: string;
  readonly external_id: string;
}

interface Seeded {
  readonly ids: Readonly<Record<string, string>>;
  readonly runs: Readonly<Record<string, string>>;
}

export const triggerRow = (page: Page, name: string | RegExp) =>
  page.locator('[data-design="trigger-row"]').filter({ hasText: name });

const startsWith = (label: string) =>
  new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);

export const pickWhen = async (
  page: Page,
  path: readonly [string, ...string[]],
  root: Page | Locator = page
) => {
  const last = path.at(-1) ?? path[0];
  await root.locator('[data-design="when-chip"]').click();
  for (const label of path.slice(0, -1)) {
    await page.getByRole("menuitem", { name: startsWith(label) }).click();
  }
  await page
    .getByRole("menuitemcheckbox", { name: startsWith(last) })
    .last()
    .click();
  while ((await page.getByRole("menu").count()) > 0) {
    await page.keyboard.press("Escape");
  }
};

export const triggerPane = (page: Page) =>
  page.locator('[data-design="trigger-pane"]');

export const clearTriggers = (page: Page) =>
  page.evaluate(async () => {
    const list = (await (
      await fetch("/v1/triggers", { credentials: "include" })
    ).json()) as { id: string }[];
    await Promise.all(
      list.map(({ id }) =>
        fetch(`/v1/triggers/${id}`, {
          method: "DELETE",
          credentials: "include",
        })
      )
    );
  });

const channelMessages = async () => {
  const rows = await stackQuery<Channel>(
    `SELECT m.conversation_id, m.external_id
     FROM chat_messages m JOIN chat_conversations c ON c.id = m.conversation_id
     WHERE c.kind = 'channel' AND m.deleted_at IS NULL AND m.author_external_id IS NOT NULL
     ORDER BY m.sent_at DESC LIMIT 4`
  );
  const [channel, done, scheduled, skipped] = rows;
  if (!(channel && done && scheduled && skipped)) {
    throw new Error("the canonical seed needs four channel messages");
  }
  return { channel, done, scheduled, skipped };
};

export const seedTriggers = async (page: Page) => {
  await page.goto("/settings/triggers");
  const sources = await channelMessages();
  const seeded = (await page.evaluate(
    async ({ sources, messages, names }) => {
      const { channel } = sources;
      const json = async <T>(path: string, init?: RequestInit) => {
        const response = await fetch(path, {
          credentials: "include",
          headers: { "content-type": "application/json" },
          ...init,
        });
        if (!response.ok) {
          throw new Error(
            `${path} ${response.status} ${await response.text()}`
          );
        }
        return (await response.json()) as T;
      };
      const post = <T>(path: string, body: unknown) =>
        json<T>(path, { method: "POST", body: JSON.stringify(body) });
      const triggers = await json<{ id: string }[]>("/v1/triggers");
      await Promise.all(
        triggers.map(({ id }) =>
          fetch(`/v1/triggers/${id}`, {
            method: "DELETE",
            credentials: "include",
          })
        )
      );
      const keys = await json<{ id: string; shared: boolean }[]>(
        "/v1/agents/connections"
      );
      const key =
        keys.find(({ shared }) => shared) ??
        (await post<{ id: string }>("/v1/agents/connections", {
          _tag: "PasteKey",
          key: "fake_e2e_key_1234",
          shared: true,
        }));
      const agent = { connectionId: key.id, targetId: "demo" };
      const create = (body: Record<string, unknown>) =>
        post<{ id: string }>("/v1/triggers", {
          agent: { _tag: "Connected", ...agent },
          ...body,
        });
      const message = (conditions: unknown[]) => ({
        sources: [{ _tag: "Message", conditions }],
      });
      const bug = await create({
        name: names.bug,
        scope: "team",
        when: message([
          { fieldId: "type", op: { _tag: "Is", values: ["bug"] } },
        ]),
        prompt: "Find the cause and open a draft PR.",
      });
      const escalations = await create({
        name: names.escalations,
        scope: "team",
        when: message([
          { fieldId: "priority", op: { _tag: "Is", values: ["urgent"] } },
        ]),
        routes: [
          {
            _tag: "Channel",
            conversationId: channel.conversation_id,
            mode: "post",
          },
        ],
        prompt: "Summarise the escalation for the on-call team.",
      });
      const catchUp = await create({
        name: names.catchUp,
        scope: "personal",
        when: {
          sources: [
            {
              _tag: "Schedule",
              at: "09:00",
              days: ["monday", "tuesday", "wednesday", "thursday", "friday"],
              reads: [channel.conversation_id],
            },
          ],
        },
        routes: [],
        prompt: "Tell me what I missed.",
      });
      const dms = await create({
        name: names.dms,
        scope: "personal",
        when: message([
          { fieldId: "type", op: { _tag: "Is", values: ["question"] } },
        ]),
        prompt: "Draft a reply.",
      });
      await fetch(`/v1/triggers/${dms.id}/enabled`, {
        method: "PUT",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled: false }),
      });
      const run = (text: string, from: typeof channel) =>
        post<{ id: string }>("/v1/agents/runs", {
          ...agent,
          prompt: text,
          title: text.replace(" [fail]", ""),
          source: {
            _tag: "ChatThread",
            conversationId: from.conversation_id,
            threadRootId: from.external_id,
            messageId: from.external_id,
            label: "#support",
            excerpt: text.replace(" [fail]", ""),
          },
          bound: false,
        });
      const failed = await run(messages.failed, channel);
      const done = await run(messages.done, sources.done);
      const undelivered = await run("Webhooks are failing", sources.skipped);
      const scheduled = await run(
        "Catch up on what I missed",
        sources.scheduled
      );
      return {
        ids: {
          bug: bug.id,
          escalations: escalations.id,
          catchUp: catchUp.id,
          dms: dms.id,
        },
        runs: {
          failed: failed.id,
          done: done.id,
          scheduled: scheduled.id,
          undelivered: undelivered.id,
        },
      };
    },
    {
      sources,
      messages: { failed: FAILED_MESSAGE, done: DONE_MESSAGE },
      names: {
        bug: BUG_TRIAGE,
        escalations: ESCALATIONS,
        catchUp: CATCH_UP,
        dms: DM_QUESTIONS,
      },
    }
  )) as Seeded;
  const attach = (
    runId: string,
    triggerId: string,
    cause: string,
    minutesAgo: number,
    extra: { deliveries?: unknown; match?: unknown } = {}
  ) =>
    stackQuery(
      `UPDATE agent_runs SET trigger_id = $2, trigger_cause = $3,
         created_at = now() - make_interval(mins => $4),
         deliveries = coalesce($5::jsonb, deliveries), match = coalesce($6::jsonb, match)
       WHERE id = $1`,
      [
        runId,
        triggerId,
        cause,
        minutesAgo,
        extra.deliveries === undefined
          ? null
          : JSON.stringify(extra.deliveries),
        extra.match === undefined ? null : JSON.stringify(extra.match),
      ]
    );
  const { ids, runs } = seeded;
  await stackQuery(
    "UPDATE triggers SET enabled_at = '2000-01-01' WHERE id = ANY($1) AND enabled_at IS NOT NULL",
    [Object.values(ids)]
  );
  await attach(runs.failed ?? "", ids.escalations ?? "", "message", 20, {
    match: { sensitivity: "relaxed", typeP: 0.84, aboutP: null, drafted: true },
  });
  await attach(runs.undelivered ?? "", ids.escalations ?? "", "message", 30, {
    deliveries: [
      {
        route: "Channel",
        ok: false,
        reason: "The owner isn't in that channel.",
        at: new Date(Date.now() - 29 * 60_000).toISOString(),
      },
    ],
  });
  await attach(runs.done ?? "", ids.escalations ?? "", "message", 60 * 24, {
    match: {
      sensitivity: "standard",
      typeP: 0.96,
      aboutP: null,
      drafted: false,
    },
    deliveries: [
      {
        route: "Channel",
        ok: true,
        reason: null,
        at: new Date(Date.now() - 23 * 60 * 60_000).toISOString(),
      },
    ],
  });
  await attach(runs.scheduled ?? "", ids.catchUp ?? "", "schedule", 90);
  await stackQuery(
    `INSERT INTO trigger_skips (id, organization_id, trigger_id, reason, fired, would_fire_at, at)
     SELECT 'tskip_e2e', organization_id, id, 'below_sensitivity', $2::jsonb, 'relaxed', now() - interval '40 minutes'
     FROM triggers WHERE id = $1
     ON CONFLICT (id) DO UPDATE SET trigger_id = excluded.trigger_id, at = excluded.at`,
    [
      ids.escalations,
      JSON.stringify({
        _tag: "Matched",
        conversationId: sources.skipped.conversation_id,
        messageId: sources.skipped.external_id,
      }),
    ]
  );
  return seeded;
};
