import type { ConnectCredentials } from "@avazal/chat/chat-provider";
import { Rejected } from "@avazal/chat/errors";
import type {
  ConnectCommand,
  ConnectInvites,
  ConnectResult,
} from "@avazal/schema/chat-connect";
import { ExternalId } from "@avazal/schema/chat-ids";
import { Clock, Effect, Option, Schema } from "effect";
import { nextCursor } from "./cursor-pages";
import { AuthTest } from "./schemas/auth-test";
import { ConversationInfo, Empty, UserInfo } from "./schemas/responses";
import { mapWriteError } from "./slack-writes";
import type { Caller, SlackWireShape } from "./wire";

const Listing = Schema.Struct({
  invites: Schema.Array(
    Schema.Struct({
      direction: Schema.Literal("incoming", "outgoing"),
      status: Schema.String,
      invite: Schema.Struct({
        id: ExternalId,
        date_invalid: Schema.optional(Schema.Number),
        inviting_team: Schema.Struct({ id: ExternalId, name: Schema.String }),
      }),
      acceptances: Schema.optional(
        Schema.Array(
          Schema.Struct({
            approval_status: Schema.String,
            date_invalid: Schema.optional(Schema.Number),
            accepting_team: Schema.Struct({
              id: ExternalId,
              name: Schema.String,
            }),
            reviews: Schema.optional(
              Schema.Array(
                Schema.Struct({
                  type: Schema.String,
                  reviewing_team: Schema.Struct({ id: ExternalId }),
                })
              )
            ),
          })
        )
      ),
      channel: Schema.optional(
        Schema.Struct({ id: ExternalId, name: Schema.optional(Schema.String) })
      ),
    })
  ),
  response_metadata: Schema.optional(
    Schema.Struct({ next_cursor: Schema.optional(Schema.String) })
  ),
});
const Result = Schema.Struct({
  invite_id: Schema.optional(ExternalId),
  channel_id: Schema.optional(ExternalId),
});
const denied = () =>
  new Rejected({
    reason:
      "Slack Connect requires a matching installation and current workspace administrator access",
  });

export const makeSlackConnect = (wire: SlackWireShape) => {
  const verify = (credentials: ConnectCredentials, scope: string) =>
    Effect.gen(function* () {
      if (!credentials.scopes.includes(scope)) {
        return yield* new Rejected({
          reason: `Reconnect Slack Connect to grant ${scope}`,
          recovery: "reconnectSlackConnect",
        });
      }
      const caller = {
        token: credentials.botToken,
        teamId: credentials.teamId,
      };
      const actor = {
        token: credentials.actorToken,
        teamId: credentials.teamId,
      };
      const bot = yield* wire.call("auth.test", {}, AuthTest, caller);
      const user = yield* wire.call("auth.test", {}, AuthTest, actor);
      if (
        !bot.bot_id ||
        bot.team_id !== credentials.teamId ||
        user.team_id !== credentials.teamId ||
        user.user_id !== credentials.actorId ||
        user.bot_id
      ) {
        return yield* denied();
      }
      for (const memberId of new Set([
        credentials.actorId,
        credentials.installerId,
      ])) {
        const { user: profile } = yield* wire.call(
          "users.info",
          { user: memberId },
          UserInfo,
          actor
        );
        if (
          profile.id !== memberId ||
          profile.team_id !== credentials.teamId ||
          profile.deleted ||
          profile.is_bot ||
          profile.is_restricted ||
          profile.is_ultra_restricted ||
          !(profile.is_admin || profile.is_owner)
        ) {
          return yield* denied();
        }
      }
      return { caller, actor };
    });
  const list = (credentials: ConnectCredentials, cursor?: string) =>
    Effect.gen(function* () {
      const { caller } = yield* verify(
        credentials,
        "conversations.connect:manage"
      );
      const result = yield* wire.call(
        "conversations.listConnectInvites",
        { team_id: credentials.teamId, count: 100, cursor },
        Listing,
        caller
      );
      const now = (yield* Clock.currentTimeMillis) / 1000;
      return {
        canInvite: credentials.scopes.includes("conversations.connect:write"),
        invites: result.invites.map((row) => ({
          id: row.invite.id,
          direction: row.direction,
          status: row.status,
          channelId: row.channel?.id ?? null,
          channelName: row.channel?.name ?? null,
          invitingTeamId: row.invite.inviting_team.id,
          invitingTeamName: row.invite.inviting_team.name,
          canAccept:
            row.direction === "incoming" &&
            row.status === "sent" &&
            (row.invite.date_invalid === undefined ||
              row.invite.date_invalid > now) &&
            !(row.acceptances ?? []).some(
              (item) => item.accepting_team.id === credentials.teamId
            ),
          pendingTeams: (row.acceptances ?? [])
            .filter(
              (item) =>
                item.approval_status === "pending_approval" &&
                (item.date_invalid === undefined || item.date_invalid > now) &&
                (row.direction === "outgoing" ||
                  item.accepting_team.id === credentials.teamId) &&
                !(item.reviews ?? []).some(
                  (review) => review.reviewing_team.id === credentials.teamId
                )
            )
            .map((item) => item.accepting_team),
        })),
        nextCursor: Option.getOrNull(nextCursor(result)),
      } satisfies ConnectInvites;
    }).pipe(
      Effect.mapError((error) =>
        error._tag === "Rejected" ? error : mapWriteError(error)
      ),
      Effect.withSpan("SlackConnect.list")
    );
  const invite = (
    command: Extract<ConnectCommand, { _tag: "Invite" }>,
    caller: Caller,
    actor: Caller
  ) =>
    Effect.gen(function* () {
      const { channel } = yield* wire.call(
        "conversations.info",
        { channel: command.channelId },
        ConversationInfo,
        actor
      );
      if (
        channel.id !== command.channelId ||
        channel.is_archived ||
        channel.is_im ||
        channel.is_mpim
      ) {
        return yield* new Rejected({
          reason: "This channel cannot receive a Slack Connect invitation",
        });
      }
      const result = yield* wire.call(
        "conversations.inviteShared",
        {
          channel: command.channelId,
          external_limited: command.externalLimited,
          ...(command.recipient._tag === "Email"
            ? { emails: JSON.stringify([command.recipient.email]) }
            : { user_ids: JSON.stringify([command.recipient.memberId]) }),
        },
        Schema.Struct({ invite_id: ExternalId }),
        caller
      );
      return {
        inviteId: result.invite_id,
        channelId: command.channelId,
        state: "sent",
      } satisfies ConnectResult;
    });
  const write = (credentials: ConnectCredentials, command: ConnectCommand) =>
    Effect.gen(function* () {
      const manage = command._tag === "Approve" || command._tag === "Decline";
      const { caller, actor } = yield* verify(
        credentials,
        manage ? "conversations.connect:manage" : "conversations.connect:write"
      );
      switch (command._tag) {
        case "Invite":
          return yield* invite(command, caller, actor);
        case "Accept": {
          const result = yield* wire.call(
            "conversations.acceptSharedInvite",
            {
              invite_id: command.inviteId,
              channel_name: command.channelName,
              is_private: command.isPrivate,
              team_id: credentials.teamId,
              free_trial_accepted: false,
            },
            Result,
            caller
          );
          return {
            inviteId: result.invite_id ?? command.inviteId,
            channelId: result.channel_id ?? null,
            state: "accepted",
          } satisfies ConnectResult;
        }
        case "Approve":
        case "Decline":
          yield* wire.call(
            command._tag === "Approve"
              ? "conversations.approveSharedInvite"
              : "conversations.declineSharedInvite",
            { invite_id: command.inviteId, target_team: command.targetTeam },
            Empty,
            caller
          );
          return {
            inviteId: command.inviteId,
            channelId: null,
            state: command._tag === "Approve" ? "approved" : "declined",
          } satisfies ConnectResult;
        default: {
          const neverCommand: never = command;
          return neverCommand;
        }
      }
    }).pipe(
      Effect.mapError((error) =>
        error._tag === "Rejected" ? error : mapWriteError(error)
      ),
      Effect.withSpan("SlackConnect.write")
    );
  return { connectInvites: list, connectWrite: write };
};
