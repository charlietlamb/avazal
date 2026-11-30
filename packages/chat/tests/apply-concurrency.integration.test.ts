import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import {
  chatEvent,
  chatMessage,
  chatReaction,
  chatWorkspace,
} from "@avazal/db/schema";
import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { and, asc, eq } from "drizzle-orm";
import { Effect } from "effect";
import {
  ChatTestLive,
  conversation,
  joined,
  message,
  setUpWorkspace,
  upsert,
  x,
} from "./chat-fixtures";

const WIDTH = 20;
const GENERAL = x("C0GENERAL");
const RANDOM = x("C0RANDOM");
const ROOT = "1700000000.000100";

const many = <A>(make: (index: number) => A) =>
  Array.from({ length: WIDTH }, (_, index) => make(index));

const member = (index: number) => x(`U0R${index}`);

const reply = (index: number) =>
  message(`${1_700_000_100 + index}.000000`, `reply ${index}`, {
    author: { _tag: "Member", memberId: member(index) },
    thread: {
      rootId: x(ROOT),
      replyCount: 0,
      replyMemberIds: [],
      latestReplyAt: null,
      broadcast: false,
      locked: false,
    },
  });

const rootRow = (workspaceId: ChatWorkspaceId, messageId: ExternalId) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({
          replyCount: chatMessage.replyCount,
          replyMemberIds: chatMessage.replyMemberIds,
          editedAt: chatMessage.editedAt,
        })
        .from(chatMessage)
        .where(
          and(
            eq(chatMessage.workspaceId, workspaceId),
            eq(chatMessage.externalId, messageId)
          )
        )
    )
  ).pipe(Effect.map(([row]) => row));

it.layer(ChatTestLive)("concurrent applies to one workspace", (it) => {
  it.effect(
    "parallel replies, reactions, edits and new messages stay correct",
    () =>
      Effect.gen(function* () {
        const setup = yield* setUpWorkspace("apply_concurrency");
        yield* setup.apply([
          conversation(GENERAL),
          joined(GENERAL),
          conversation(RANDOM),
          joined(RANDOM),
          upsert(message(ROOT, "root"), GENERAL),
        ]);
        const db = yield* Database;
        const [before] = yield* Effect.promise(() =>
          db
            .select({ head: chatWorkspace.eventSeq })
            .from(chatWorkspace)
            .where(eq(chatWorkspace.id, setup.workspaceId))
        );

        yield* Effect.all(
          [
            ...many((index) => setup.apply([upsert(reply(index), GENERAL)])),
            ...many((index) =>
              setup.apply([
                {
                  _tag: "ReactionAdded",
                  conversationId: GENERAL,
                  messageId: x(ROOT),
                  emoji: "eyes",
                  memberId: member(index),
                  at: new Date(0),
                },
              ])
            ),
            ...many((index) =>
              setup.apply([
                upsert(
                  message(ROOT, `edit ${index}`, {
                    editedAt: new Date(1_700_000_500_000 + index * 1000),
                  }),
                  GENERAL
                ),
              ])
            ),
            ...many((index) =>
              setup.apply([
                upsert(
                  message(`${1_700_001_000 + index}.000000`, `new ${index}`),
                  index % 2 === 0 ? GENERAL : RANDOM
                ),
              ])
            ),
          ],
          { concurrency: "unbounded" }
        );

        const root = yield* rootRow(setup.workspaceId, x(ROOT));
        expect(root?.replyCount).toBe(WIDTH);
        expect([...(root?.replyMemberIds ?? [])].sort()).toEqual(
          many(member).sort()
        );
        expect(root?.editedAt?.getTime()).toBe(
          1_700_000_500_000 + (WIDTH - 1) * 1000
        );

        const reactions = yield* Effect.promise(() =>
          db
            .select({ memberId: chatReaction.memberExternalId })
            .from(chatReaction)
            .where(eq(chatReaction.workspaceId, setup.workspaceId))
        );
        expect(reactions.length).toBe(WIDTH);

        const messages = yield* Effect.promise(() =>
          db
            .select({ id: chatMessage.externalId })
            .from(chatMessage)
            .where(eq(chatMessage.workspaceId, setup.workspaceId))
        );
        expect(messages.length).toBe(1 + WIDTH * 2);

        const [after] = yield* Effect.promise(() =>
          db
            .select({ head: chatWorkspace.eventSeq })
            .from(chatWorkspace)
            .where(eq(chatWorkspace.id, setup.workspaceId))
        );
        const seqs = yield* Effect.promise(() =>
          db
            .select({ seq: chatEvent.seq })
            .from(chatEvent)
            .where(eq(chatEvent.workspaceId, setup.workspaceId))
            .orderBy(asc(chatEvent.seq))
        );
        expect(seqs.map((row) => row.seq)).toEqual(
          Array.from({ length: after?.head ?? 0 }, (_, index) => index + 1)
        );
        expect((after?.head ?? 0) - (before?.head ?? 0)).toBeGreaterThan(
          WIDTH * 3
        );
      })
  );
});
