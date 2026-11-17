import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import {
  account,
  chatBotGrant,
  chatConversation,
  chatOperation,
  chatScheduledMetadata,
  chatWorkspace,
} from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { seedMember } from "@avazal/testing/fixtures";
import { eq } from "drizzle-orm";
import { Effect, Layer, Option } from "effect";
import { ChatAccounts } from "../../src/repositories/accounts/chat-accounts";
import {
  ChatBotGrants,
  ChatBotGrantsLive,
} from "../../src/repositories/accounts/chat-bot-grants";
import {
  ChatDeletion,
  ChatDeletionLive,
} from "../../src/repositories/accounts/chat-deletion";
import { viewerIn } from "../../src/repositories/db/viewer";
import {
  ChatTestLive,
  conversation,
  joined,
  setUpWorkspace,
  x,
} from "../chat-fixtures";

it.effect(
  "bot grants bind installer/team/tenant and revocation removes credentials and retained private records",
  () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const grants = yield* ChatBotGrants;
      const first = yield* setUpWorkspace("botgrantfirst");
      const other = yield* setUpWorkspace("botgrantother");
      yield* Effect.promise(() =>
        db
          .update(chatWorkspace)
          .set({ provider: "slack" })
          .where(eq(chatWorkspace.id, first.workspaceId))
      );
      const linked = {
        id: "bot-auth-fixture",
        accountId: "T0botgrantfirst:U0ME",
        providerId: "slack-connect",
        userId: first.owner.userId,
      };
      yield* Effect.promise(() =>
        db.insert(account).values({
          ...linked,
          createdAt: new Date(),
          updatedAt: new Date(),
          scope: "conversations.connect:manage",
          accessToken: "encrypted-fixture-value",
        })
      );
      const bot = {
        authAccountId: linked.id,
        identity: {
          workspaceExternalId: x("T0botgrantfirst"),
          memberId: x("U0ME"),
        },
        userId: linked.userId,
      };
      expect(
        yield* grants.link(
          {
            ...bot,
            identity: { ...bot.identity, workspaceExternalId: x("TWRONG") },
          },
          first.owner.organizationId
        )
      ).toBe(false);
      expect(yield* grants.link(bot, other.owner.organizationId)).toBe(false);
      expect(yield* grants.link(bot, first.owner.organizationId)).toBe(true);
      const viewer = yield* Effect.promise(() =>
        viewerIn(db, first.owner, first.workspaceId)
      );
      const otherViewer = yield* Effect.promise(() =>
        viewerIn(db, other.owner, other.workspaceId)
      );
      if (!(viewer && otherViewer)) {
        return yield* Effect.dieMessage("Missing fixture viewer");
      }
      expect(Option.isSome(yield* grants.find(viewer))).toBe(true);
      expect(Option.isNone(yield* grants.find(otherViewer))).toBe(true);
      expect(
        Option.isNone(
          yield* grants.find({
            ...viewer,
            workspace: {
              ...viewer.workspace,
              organizationId: other.owner.organizationId,
            },
          })
        )
      ).toBe(true);
      const colleague = yield* seedMember(
        first.owner.organizationId,
        "bot-grant-colleague"
      );
      const colleagueAccountId = yield* (yield* ChatAccounts).upsertAccount({
        workspaceId: first.workspaceId,
        organizationId: first.owner.organizationId,
        userId: colleague.userId,
        authAccountId: null,
        memberExternalId: x("UCOLLEAGUE"),
        scope: null,
      });
      yield* first.apply([conversation(x("C1")), joined(x("C1"))]);
      const [channel] = yield* Effect.promise(() =>
        db
          .select()
          .from(chatConversation)
          .where(eq(chatConversation.workspaceId, first.workspaceId))
      );
      if (!channel) {
        return yield* Effect.dieMessage("Missing fixture channel");
      }
      yield* Effect.promise(() =>
        db.insert(chatScheduledMetadata).values({
          accountId: first.accountId,
          scheduledId: "Q1",
          conversationId: channel.id,
          organizationId: first.owner.organizationId,
          sendAt: new Date(),
          request: new Uint8Array([1]),
        })
      );
      yield* Effect.promise(() =>
        db.insert(chatOperation).values({
          accountId: first.accountId,
          operationId: "operation-fixture",
          organizationId: first.owner.organizationId,
          createdAt: new Date(),
          record: new Uint8Array([1]),
        })
      );
      expect(yield* grants.orphanedBy(first.accountId)).toEqual([]);
      yield* (yield* ChatDeletion).revokeAccount(first.accountId);
      expect(
        yield* Effect.promise(() => db.select().from(chatScheduledMetadata))
      ).toEqual([]);
      expect(
        yield* Effect.promise(() => db.select().from(chatOperation))
      ).toEqual([]);
      expect(
        yield* Effect.promise(() =>
          db.select().from(account).where(eq(account.id, linked.id))
        )
      ).toHaveLength(1);
      expect(Option.isSome(yield* grants.find(viewer))).toBe(true);
      expect(yield* grants.orphanedBy(colleagueAccountId)).toEqual([
        {
          userId: linked.userId,
          providerId: linked.providerId,
          providerAccountId: linked.accountId,
        },
      ]);
      expect(
        (yield* Effect.promise(() =>
          db
            .select()
            .from(chatWorkspace)
            .where(eq(chatWorkspace.id, first.workspaceId))
        )).length
      ).toBe(1);
      yield* (yield* ChatDeletion).revokeAccount(colleagueAccountId);
      expect(
        yield* Effect.promise(() =>
          db.select().from(account).where(eq(account.id, linked.id))
        )
      ).toEqual([]);
      expect(
        yield* Effect.promise(() => db.select().from(chatBotGrant))
      ).toEqual([]);
    }).pipe(
      Effect.provide(
        Layer.mergeAll(ChatBotGrantsLive, ChatDeletionLive).pipe(
          Layer.provideMerge(ChatTestLive)
        )
      )
    )
);
