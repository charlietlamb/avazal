import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatAccount, chatWorkspace } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Layer, Option } from "effect";
import {
  SlackActors,
  SlackActorsLive,
} from "../../src/repositories/accounts/slack-actors";
import {
  ChatTestLive,
  conversation,
  ME,
  setUpWorkspace,
  x,
} from "../chat-fixtures";

it.effect(
  "SR-10 a Slack actor resolves only through a connected Slack workspace and an active account",
  () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const actors = yield* SlackActors;
      const connected = yield* setUpWorkspace("actorsslack");
      const sandbox = yield* setUpWorkspace("actorssandbox");
      const setWorkspace = (
        workspaceId: string,
        values: Partial<typeof chatWorkspace.$inferInsert>
      ) =>
        Effect.promise(() =>
          db
            .update(chatWorkspace)
            .set(values)
            .where(eq(chatWorkspace.id, workspaceId))
        );
      yield* setWorkspace(connected.workspaceId, { provider: "slack" });

      expect(yield* actors.resolve(x("T0actorsslack"), ME)).toEqual([
        {
          accountId: connected.accountId,
          organizationId: connected.owner.organizationId,
          userId: connected.owner.userId,
          workspaceId: connected.workspaceId,
        },
      ]);
      expect(yield* actors.resolve(x("T0unknown"), ME)).toEqual([]);
      expect(yield* actors.resolve(x("T0actorssandbox"), ME)).toEqual([]);
      expect(yield* actors.resolve(x("T0actorsslack"), x("U0OTHER"))).toEqual(
        []
      );
      expect(sandbox.workspaceId).not.toBe(connected.workspaceId);

      yield* Effect.promise(() =>
        db
          .update(chatAccount)
          .set({ status: "revoked" })
          .where(eq(chatAccount.id, connected.accountId))
      );
      expect(yield* actors.resolve(x("T0actorsslack"), ME)).toEqual([]);

      yield* Effect.promise(() =>
        db
          .update(chatAccount)
          .set({ status: "active" })
          .where(eq(chatAccount.id, connected.accountId))
      );
      yield* setWorkspace(connected.workspaceId, { status: "disconnected" });
      expect(yield* actors.resolve(x("T0actorsslack"), ME)).toEqual([]);
    }).pipe(
      Effect.provide(SlackActorsLive.pipe(Layer.provideMerge(ChatTestLive)))
    )
);

it.effect(
  "a Slack channel resolves to its conversation only inside its own workspace",
  () =>
    Effect.gen(function* () {
      const actors = yield* SlackActors;
      const own = yield* setUpWorkspace("actorschannel");
      const other = yield* setUpWorkspace("actorsother");
      yield* own.apply([conversation(x("C0SUPPORT"))]);

      const found = yield* actors.conversation(own.workspaceId, x("C0SUPPORT"));
      expect(Option.isSome(found)).toBe(true);
      expect(
        yield* actors.conversation(other.workspaceId, x("C0SUPPORT"))
      ).toEqual(Option.none());
      expect(
        yield* actors.conversation(own.workspaceId, x("C0MISSING"))
      ).toEqual(Option.none());
    }).pipe(
      Effect.provide(SlackActorsLive.pipe(Layer.provideMerge(ChatTestLive)))
    )
);
