import { expect } from "bun:test";
import { ChatMessages } from "@avazal/chat/repositories/sealing/sealed-tables";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { chatConversation, chatMessage } from "@avazal/db/schema";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Clock, Effect } from "effect";
import fc from "fast-check";
import { ChatIngest } from "../../src/services/ingest/ingest";
import { connect, drainJobs, harness, signed } from "../harness";

const { alice, bob, general, team } = DEFAULT_WORKSPACE;

type Step = "post" | "edit" | "delete";

const ORIGINAL = "original words";
const EDITED = "edited words";

const eventsFor = (ts: string): Record<Step, unknown> => {
  const original = { type: "message", user: bob, ts, text: ORIGINAL };
  return {
    post: { ...original, channel: general, event_ts: ts },
    edit: {
      type: "message",
      subtype: "message_changed",
      hidden: true,
      channel: general,
      event_ts: `${ts.slice(0, -1)}1`,
      message: { ...original, text: EDITED, edited: { user: bob, ts } },
      previous_message: original,
    },
    delete: {
      type: "message",
      subtype: "message_deleted",
      hidden: true,
      channel: general,
      deleted_ts: ts,
      event_ts: `${ts.slice(0, -1)}2`,
      previous_message: original,
    },
  };
};

const orderings = fc.sample(
  fc
    .shuffledSubarray<Step>(["post", "edit", "delete"], { minLength: 1 })
    .chain((steps) =>
      fc
        .array(fc.constantFrom(...steps), { maxLength: 2 })
        .chain((repeats) => fc.shuffledSubarray([...steps, ...repeats]))
        .map((delivered) => (delivered.length === 0 ? steps : delivered))
    ),
  { seed: 20_261_129, numRuns: 24 }
);

const expected = (steps: readonly Step[]) => {
  if (steps.includes("delete")) {
    return { deleted: true, text: "", searchable: false };
  }
  return {
    deleted: false,
    text: steps.includes("edit") ? EDITED : ORIGINAL,
    searchable: true,
  };
};

const stored = (ts: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const rows = yield* Effect.promise(() =>
      db
        .select({
          workspaceId: chatMessage.workspaceId,
          conversationId: chatMessage.conversationId,
          externalId: chatMessage.externalId,
          content: chatMessage.content,
          deletedAt: chatMessage.deletedAt,
          searchTerms: chatMessage.searchTerms,
        })
        .from(chatMessage)
        .innerJoin(
          chatConversation,
          eq(chatConversation.id, chatMessage.conversationId)
        )
        .where(
          and(
            eq(chatConversation.externalId, general),
            eq(chatMessage.externalId, ts)
          )
        )
    );
    const [row] = yield* sealed.open(ChatMessages, rows);
    return row === undefined
      ? undefined
      : {
          deleted: row.deletedAt !== null,
          text: plainText(row.content),
          searchable: row.searchTerms.length > 0,
        };
  });

it.live(harness(true), 120_000)("event ordering", (it) => {
  it.effect(
    "posts, edits and deletes converge whatever order and repeats they arrive in",
    () =>
      Effect.gen(function* () {
        yield* connect("event-order", alice);
        yield* drainJobs();
        const ingest = yield* ChatIngest;
        const outcomes: unknown[] = [];
        for (const [index, steps] of orderings.entries()) {
          const ts = `1792920${String(index).padStart(3, "0")}.000100`;
          const events = eventsFor(ts);
          for (const [at, step] of steps.entries()) {
            const now = yield* Clock.currentTimeMillis;
            yield* ingest.receive(
              SLACK_PROVIDER_ID,
              signed(
                {
                  type: "event_callback",
                  team_id: team,
                  event_id: `Ev0ORDER${index}${step}${at}`,
                  event_time: Math.floor(now / 1000),
                  authorizations: [{ user_id: alice, is_bot: false }],
                  event: events[step],
                },
                now
              ),
              { trusted: false }
            );
          }
          yield* drainJobs();
          outcomes.push({ steps, state: yield* stored(ts) });
        }
        expect(outcomes).toEqual(
          orderings.map((steps) => ({ steps, state: expected(steps) }))
        );
      })
  );
});
