import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatAccount, member } from "@avazal/db/schema";
import { toConversationId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Effect, Layer, Option } from "effect";
import { ChatEvents, ChatEventsLive } from "../../src/repositories/chat-events";
import { ChatStore } from "../../src/repositories/chat-store";
import { viewerIn, viewerOf } from "../../src/repositories/db/viewer";
import {
  ChatTestLive,
  conversation,
  joined,
  message,
  setUpWorkspace,
  upsert,
  x,
} from "../chat-fixtures";

const CHANNEL = x("C0LEAK");

const Live = ChatEventsLive.pipe(Layer.provideMerge(ChatTestLive));

const seeded = (slug: string) =>
  Effect.gen(function* () {
    const space = yield* setUpWorkspace(slug);
    yield* space.apply([
      conversation(CHANNEL),
      joined(CHANNEL),
      upsert(message("700", "before"), CHANNEL),
    ]);
    const db = yield* Database;
    const [row] = yield* Effect.promise(() =>
      db
        .select({ id: chatAccount.id })
        .from(chatAccount)
        .where(eq(chatAccount.workspaceId, space.workspaceId))
    );
    const store = yield* ChatStore;
    const conversationId = yield* Effect.map(
      Effect.promise(() =>
        db.query.chatConversation.findFirst({
          where: (table, { eq: equals }) =>
            equals(table.workspaceId, space.workspaceId),
        })
      ),
      (found) => toConversationId(found?.id)
    );
    return { ...space, db, store, conversationId, accountId: row?.id };
  });

const sees = (space: Effect.Effect.Success<ReturnType<typeof seeded>>) =>
  Effect.gen(function* () {
    const events = yield* ChatEvents;
    const listed = yield* events.list(space.owner, space.workspaceId, 0);
    const conversation = yield* Effect.promise(() =>
      viewerOf(space.db, space.owner, space.conversationId)
    );
    const workspace = yield* Effect.promise(() =>
      viewerIn(space.db, space.owner, space.workspaceId)
    );
    return {
      events: Option.isSome(listed) && listed.value.events.length > 0,
      conversation: conversation !== undefined,
      workspace: workspace !== undefined,
    };
  });

const NOTHING = { events: false, conversation: false, workspace: false };
const EVERYTHING = { events: true, conversation: true, workspace: true };

it.layer(Live)("chat events stop at the access boundary", (test) => {
  test.effect("a removed member gets no chat events or viewer", () =>
    Effect.gen(function* () {
      const space = yield* seeded("leak-removed");
      expect(yield* sees(space)).toEqual(EVERYTHING);
      yield* Effect.promise(() =>
        space.db
          .delete(member)
          .where(
            and(
              eq(member.userId, space.owner.userId),
              eq(member.organizationId, space.owner.organizationId)
            )
          )
      );
      yield* space.apply([upsert(message("701", "after"), CHANNEL)]);
      expect(yield* sees(space)).toEqual(NOTHING);
    })
  );

  test.effect("a revoked chat account gets no chat events or viewer", () =>
    Effect.gen(function* () {
      const space = yield* seeded("leak-revoked");
      expect(yield* sees(space)).toEqual(EVERYTHING);
      yield* Effect.promise(() =>
        space.db
          .update(chatAccount)
          .set({ status: "revoked" })
          .where(eq(chatAccount.workspaceId, space.workspaceId))
      );
      yield* space.apply([upsert(message("702", "after"), CHANNEL)]);
      expect(yield* sees(space)).toEqual(NOTHING);
    })
  );
});
