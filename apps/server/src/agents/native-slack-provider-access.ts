import { ownedBy } from "@avazal/chat/repositories/db/viewer";
import { ChatTokens } from "@avazal/chat-sync/services/connections/chat-tokens";
import { Database } from "@avazal/db/client";
import {
  account,
  chatAccount,
  chatConversation,
  chatMembership,
  chatWorkspace,
  member,
} from "@avazal/db/schema";
import type {
  SlackDestination,
  SlackNativeInput,
} from "@avazal/schema/ambient/triggers/native-slack";
import { SlackChannelId, toConversationId } from "@avazal/schema/chat/ids";
import type { Member } from "@avazal/schema/principal";
import { AuthTest } from "@avazal/slack/schemas/auth-test";
import { ConversationInfo } from "@avazal/slack/schemas/responses";
import {
  type Caller,
  SLACK_PROVIDER_ID,
  SlackWire,
} from "@avazal/slack/transport/wire";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { Effect, Option } from "effect";

const MAX_CHANNELS = 10;

const scopeOf = ({ event, readScope }: SlackNativeInput) => {
  if (event._tag !== "SlackMessage") {
    return [...new Set(readScope)];
  }
  return readScope.includes(event.conversationId)
    ? [event.conversationId]
    : undefined;
};

export const makeNativeSlackAccess = Effect.gen(function* () {
  const db = yield* Database;
  const tokens = yield* ChatTokens;
  const wire = yield* SlackWire;

  const authorized = (owner: Member, approved: SlackDestination) =>
    db
      .select({ teamId: chatWorkspace.externalId })
      .from(chatAccount)
      .innerJoin(chatWorkspace, eq(chatWorkspace.id, chatAccount.workspaceId))
      .innerJoin(account, eq(account.id, chatAccount.authAccountId))
      .innerJoin(
        member,
        and(
          eq(member.id, owner.memberId),
          eq(member.userId, chatAccount.userId),
          eq(member.organizationId, chatAccount.organizationId)
        )
      )
      .where(
        and(
          ownedBy(owner),
          eq(chatAccount.id, approved.accountId),
          eq(chatWorkspace.id, approved.workspaceId),
          eq(chatWorkspace.provider, SLACK_PROVIDER_ID),
          eq(chatWorkspace.status, "live"),
          eq(chatAccount.memberExternalId, approved.memberId),
          eq(account.userId, owner.userId),
          eq(account.providerId, SLACK_PROVIDER_ID)
        )
      );

  const caller = (owner: Member, approved: SlackDestination) =>
    Effect.gen(function* () {
      const [row] = yield* Effect.promise(() => authorized(owner, approved));
      if (row === undefined) {
        return Option.none();
      }
      const token = yield* tokens.accessToken(approved.accountId);
      const who = yield* wire.call("auth.test", {}, AuthTest, {
        token,
        teamId: null,
      });
      return who.team_id === row.teamId &&
        who.user_id === approved.memberId &&
        who.bot_id === undefined
        ? Option.some({ token, teamId: row.teamId } satisfies Caller)
        : Option.none();
    }).pipe(Effect.catchAll(() => Effect.succeedNone));

  const readable = (owner: Member, input: SlackNativeInput) =>
    Effect.gen(function* () {
      const scope = scopeOf(input);
      if (scope === undefined || scope.length > MAX_CHANNELS) {
        return Option.none();
      }
      const who = yield* caller(owner, input.destination);
      if (Option.isNone(who)) {
        return Option.none();
      }
      if (scope.length === 0) {
        return Option.some({ caller: who.value, channels: [] });
      }
      const rows = yield* Effect.promise(() =>
        db
          .select({
            conversationId: chatConversation.id,
            channelId: chatConversation.externalId,
          })
          .from(chatMembership)
          .innerJoin(
            chatConversation,
            eq(chatConversation.id, chatMembership.conversationId)
          )
          .where(
            and(
              eq(chatMembership.accountId, input.destination.accountId),
              eq(chatMembership.organizationId, owner.organizationId),
              eq(chatMembership.preview, false),
              isNull(chatMembership.leftAt),
              eq(chatConversation.workspaceId, input.destination.workspaceId),
              inArray(chatConversation.id, scope)
            )
          )
          .orderBy(chatConversation.id)
      );
      if (rows.length !== scope.length) {
        return Option.none();
      }
      const checks = yield* Effect.forEach(
        rows,
        ({ channelId }) =>
          wire.call(
            "conversations.info",
            { channel: channelId },
            ConversationInfo,
            who.value
          ),
        { concurrency: 4 }
      );
      if (
        !checks.every(
          ({ channel }, index) =>
            channel.id === rows[index]?.channelId &&
            (channel.is_member === true ||
              (channel.is_member === undefined &&
                (channel.is_im === true || channel.is_mpim === true)))
        )
      ) {
        return Option.none();
      }
      return Option.some({
        caller: who.value,
        channels: rows.map(({ conversationId, channelId }) => ({
          conversationId: toConversationId(conversationId),
          channelId: SlackChannelId.make(channelId),
        })),
      });
    }).pipe(Effect.catchAll(() => Effect.succeedNone));

  const isCurrent = (
    owner: Member,
    approved: SlackDestination,
    teamId: string | null
  ) =>
    Effect.map(
      Effect.promise(() => authorized(owner, approved)),
      ([row]) => row !== undefined && row.teamId === teamId
    );

  return { caller, readable, isCurrent };
});

export type NativeSlackAccess = Effect.Effect.Success<
  typeof makeNativeSlackAccess
>;
