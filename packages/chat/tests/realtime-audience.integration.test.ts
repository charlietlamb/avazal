import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatConversation } from "@avazal/db/schema";
import { seedMember } from "@avazal/db/testing/fixtures";
import { toConversationId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { ChatAccounts } from "../src/repositories/accounts/chat-accounts";
import type { ChatHintSignal } from "../src/services/chat-hints";
import { ChatRealtime, ChatRealtimeLive } from "../src/services/realtime";
import {
  ChatTestLive,
  conversation,
  joined,
  setUpWorkspace,
  x,
} from "./chat-fixtures";

const Harness = ChatRealtimeLive.pipe(Layer.provideMerge(ChatTestLive));

const COLLEAGUE = x("U0COLLEAGUE");
const PRIVATE = x("C0PRIVATE");
const GENERAL = x("C0GENERAL");

it.live(Harness, 30_000)("ChatRealtime.audience", (it) => {
  it.effect(
    "AmbientChanged reaches only members of the conversation it names",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const realtime = yield* ChatRealtime;
        const accounts = yield* ChatAccounts;
        const { owner, workspaceId, apply } =
          yield* setUpWorkspace("rtaudience");
        const member = yield* seedMember(owner.organizationId, "rt-colleague");
        yield* accounts.upsertAccount({
          workspaceId,
          organizationId: owner.organizationId,
          userId: member.userId,
          authAccountId: null,
          memberExternalId: COLLEAGUE,
          scope: null,
        });
        yield* apply([
          conversation(PRIVATE, { name: "private" }),
          conversation(GENERAL, { name: "general" }),
          joined(PRIVATE),
          joined(GENERAL),
          {
            _tag: "MembershipSet",
            conversationId: GENERAL,
            memberId: COLLEAGUE,
            state: "joined",
            at: new Date(0),
          },
        ]);
        const idOf = (externalId: typeof PRIVATE) =>
          Effect.promise(() =>
            db
              .select({ id: chatConversation.id })
              .from(chatConversation)
              .where(
                and(
                  eq(chatConversation.workspaceId, workspaceId),
                  eq(chatConversation.externalId, externalId)
                )
              )
          ).pipe(Effect.map(([row]) => toConversationId(row?.id ?? "")));
        const changed = (externalId: typeof PRIVATE) =>
          Effect.map(
            idOf(externalId),
            (conversationId): ChatHintSignal => ({
              _tag: "AmbientChanged",
              workspaceId,
              conversationId,
              messageId: x("1700000000.000100"),
            })
          );
        const ownerSees = yield* realtime.audience({
          organizationId: owner.organizationId,
          userId: owner.userId,
        });
        const colleagueSees = yield* realtime.audience({
          organizationId: owner.organizationId,
          userId: member.userId,
        });

        expect(yield* Effect.flatMap(changed(PRIVATE), ownerSees)).toBe(true);
        expect(yield* Effect.flatMap(changed(PRIVATE), colleagueSees)).toBe(
          false
        );
        expect(yield* Effect.flatMap(changed(GENERAL), colleagueSees)).toBe(
          true
        );
      })
  );
});
