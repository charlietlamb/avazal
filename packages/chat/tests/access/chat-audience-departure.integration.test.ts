import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { member } from "@avazal/db/schema";
import { seedMember } from "@avazal/db/testing/fixtures";
import { toConversationId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Effect, Layer, Option, Ref, Stream } from "effect";
import { ChatAccounts } from "../../src/repositories/accounts/chat-accounts";
import {
  ChatDeletion,
  ChatDeletionLive,
} from "../../src/repositories/accounts/chat-deletion";
import { ChatEvents, ChatEventsLive } from "../../src/repositories/chat-events";
import type { ChatHintSignal } from "../../src/services/chat-hints";
import { ChatHints, ChatHintsLive } from "../../src/services/chat-hints";
import { ChatRealtime, ChatRealtimeLive } from "../../src/services/realtime";
import {
  ChatTestLive,
  conversation,
  joined,
  setUpWorkspace,
  x,
} from "../chat-fixtures";

const Live = Layer.mergeAll(
  ChatRealtimeLive,
  ChatHintsLive,
  ChatEventsLive,
  ChatDeletionLive
).pipe(Layer.provideMerge(ChatTestLive));

const GENERAL = x("C0GENERAL");
const COLLEAGUE = x("U0COLLEAGUE");
const SETTLE = "400 millis";

type Departure = "removed" | "revoked";

const departed = (how: Departure) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const accounts = yield* ChatAccounts;
    const realtime = yield* ChatRealtime;
    const hints = yield* ChatHints;
    const events = yield* ChatEvents;
    const deletion = yield* ChatDeletion;
    const { owner, workspaceId, apply } = yield* setUpWorkspace(
      `departure-${how}`
    );
    const colleague = yield* seedMember(
      owner.organizationId,
      `departure-${how}-colleague`
    );
    const accountId = yield* accounts.upsertAccount({
      workspaceId,
      organizationId: owner.organizationId,
      userId: colleague.userId,
      authAccountId: null,
      memberExternalId: COLLEAGUE,
      scope: null,
    });
    yield* apply([
      conversation(GENERAL, { name: "general" }),
      joined(GENERAL),
      {
        _tag: "MembershipSet",
        conversationId: GENERAL,
        memberId: COLLEAGUE,
        state: "joined",
        at: new Date(0),
      },
    ]);
    const general = yield* Effect.promise(() =>
      db.query.chatConversation.findFirst({
        where: (table, { eq: equals }) =>
          and(
            equals(table.workspaceId, workspaceId),
            equals(table.externalId, GENERAL)
          ),
      })
    );
    const conversationId = toConversationId(general?.id);
    const before = yield* events.list(owner, workspaceId, 0);
    const seq = Option.match(before, {
      onNone: () => 0,
      onSome: ({ through }) => through,
    });

    const seen = yield* Ref.make<readonly ChatHintSignal[]>([]);
    const visible = yield* realtime.audience(colleague);
    const signals = yield* hints.subscribe(owner.organizationId);
    yield* Effect.forkScoped(
      Stream.runForEach(Stream.filterEffect(signals, visible), (signal) =>
        Ref.update(seen, (all) => [...all, signal])
      )
    );
    const typed = Effect.zipRight(
      realtime.typing(owner, { conversationId }),
      Effect.sleep(SETTLE)
    );
    const typingSeen = Effect.map(
      Ref.getAndSet(seen, []),
      (all) => all.filter((signal) => signal._tag === "Typing").length
    );

    yield* typed;
    const whileMember = yield* typingSeen;

    if (how === "removed") {
      yield* Effect.promise(() =>
        db
          .delete(member)
          .where(
            and(
              eq(member.userId, colleague.userId),
              eq(member.organizationId, colleague.organizationId)
            )
          )
      );
    }
    yield* deletion.revokeAccount(accountId);
    yield* Effect.sleep(SETTLE);
    yield* typed;
    const afterwards = yield* Ref.get(seen);

    const refreshed = yield* events.list(owner, workspaceId, seq);
    return {
      whileMember,
      afterwards: afterwards.map((signal) => signal._tag),
      ownerFeed: Option.match(refreshed, {
        onNone: () => [],
        onSome: ({ events: found }) => found.map(({ event }) => event),
      }),
      accountId,
      conversationId,
    };
  }).pipe(Effect.scoped);

it.live(Live, 30_000)("a departure mid-stream", (test) => {
  for (const how of ["removed", "revoked"] as const) {
    test.effect(
      `a ${how} member stops getting signals at the next one, and other members' sidebars refresh`,
      () =>
        Effect.gen(function* () {
          const result = yield* departed(how);
          expect(result.whileMember).toBe(1);
          expect(result.afterwards).toEqual([]);
          expect(result.ownerFeed).toEqual(
            expect.arrayContaining([
              { _tag: "member.changed", memberId: COLLEAGUE },
              {
                _tag: "membership.changed",
                conversationId: result.conversationId,
                accountId: result.accountId,
              },
            ])
          );
        })
    );
  }
});
