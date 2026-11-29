import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatAccount } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { and, eq, sql } from "drizzle-orm";
import { Clock, Duration, Effect, Option } from "effect";
import { candidateQuery } from "../../src/repositories/assistant/owed-query";
import { OWED_WINDOW } from "../../src/services/assistant/owed";
import { owedTestLayer } from "./owed-test-layer";
import { B, bulk, DM_B, ENG, world } from "./owed-world";

const LABELS = 100_000;
const CHANNELS = 50;
const HISTORY_DAYS = 90;
const ASKS = 5;
const RUNS = 20;
const BUDGET_MS = 300;

const p95 = (timings: readonly number[]) =>
  [...timings].sort((left, right) => left - right)[
    Math.ceil(timings.length * 0.95) - 1
  ] ?? Number.POSITIVE_INFINITY;

const indexesIn = (plan: unknown): readonly string[] => {
  if (Array.isArray(plan)) {
    return plan.flatMap(indexesIn);
  }
  if (plan === null || typeof plan !== "object") {
    return [];
  }
  return Object.entries(plan).flatMap(([key, value]) =>
    key === "Index Name" && typeof value === "string"
      ? [value]
      : indexesIn(value)
  );
};

it.live(owedTestLayer(50), 300_000)("owed at scale", (it) => {
  it.effect(
    "OW-21: 100,000 labels in 50 conversations: the 14-day query uses ambient_labels_created_idx and a page's p95 is under 300 ms",
    () =>
      Effect.gen(function* () {
        const w = yield* world("ow-21", CHANNELS);
        const db = yield* Database;
        const template = yield* w.say(ENG, B, "template");
        const conversations = bulk(CHANNELS).map((id) => w.placeOf(id).id);
        const now = yield* Clock.currentTimeMillis;
        const spacing = (HISTORY_DAYS * 86_400) / LABELS;
        yield* Effect.promise(() =>
          db.execute(sql`
            insert into chat_messages (organization_id, conversation_id, external_id, workspace_id, sent_at, author_external_id, kind, content, attachments, synced_at)
            select t.organization_id,
              (array[${sql.join(
                conversations.map((id) => sql`${id}`),
                sql`, `
              )}]::text[])[1 + g % ${CHANNELS}],
              (1600000000 + g)::text || '.000300',
              t.workspace_id,
              to_timestamp(${now / 1000}::double precision) - make_interval(secs => g * ${spacing}::double precision),
              'U0B', 'message', t.content, t.attachments, t.synced_at
            from generate_series(1, ${LABELS}) g, chat_messages t
            where t.conversation_id = ${template.ref.conversationId}
              and t.external_id = ${template.ref.id}`)
        );
        yield* Effect.promise(() =>
          db.execute(sql`
            insert into ambient_labels (message_source, conversation_id, message_id, organization_id, type, type_p, asks_action_p, source, policy_version, created_at)
            select 'chat', m.conversation_id, m.external_id, m.organization_id, 'other', 0.9, 0.1, 'jev', 2, m.sent_at
            from chat_messages m
            where m.organization_id = ${w.a.organizationId}
              and m.external_id like '%.000300'`)
        );
        const asked = yield* Effect.forEach(
          Array.from({ length: ASKS }, (_, index) => index),
          (index) => w.ask(DM_B, B, `can you take ask ${index}?`)
        );
        yield* Effect.promise(() =>
          db.execute(
            sql`analyze ambient_labels, chat_messages, chat_memberships, chat_conversations, chat_accounts, chat_members`
          )
        );

        const accounts = yield* Effect.promise(() =>
          db
            .select({
              id: chatAccount.id,
              memberId: chatAccount.memberExternalId,
            })
            .from(chatAccount)
            .where(
              and(
                eq(chatAccount.organizationId, w.a.organizationId),
                eq(chatAccount.userId, w.a.userId)
              )
            )
        );
        const explained = yield* Effect.promise(() =>
          db.execute(
            sql`explain (format json) ${candidateQuery(db, w.a, accounts, {
              cursor: Option.none(),
              limit: 50,
              now: new Date(now),
              since: new Date(now - Duration.toMillis(OWED_WINDOW)),
            })}`
          )
        );
        expect(indexesIn(explained.rows)).toContain(
          "ambient_labels_created_idx"
        );

        const timings = yield* Effect.forEach(
          Array.from({ length: RUNS }, (_, index) => index),
          () =>
            Effect.gen(function* () {
              const started = yield* Clock.currentTimeMillis;
              const page = yield* w.owed.page(w.a, {});
              expect(page.items.map((item) => item.ref.id)).toEqual(
                asked.map((said) => said.ref.id).reverse()
              );
              return (yield* Clock.currentTimeMillis) - started;
            })
        );
        expect(p95(timings)).toBeLessThan(BUDGET_MS);
      })
  );
});
