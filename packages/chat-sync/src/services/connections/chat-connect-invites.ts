import { Connections } from "@avazal/auth/connections/connections";
import { Rejected } from "@avazal/chat/domain/errors";
import type { ConnectCredentials } from "@avazal/chat/ports/chat-provider-types";
import { ChatBotGrants } from "@avazal/chat/repositories/accounts/chat-bot-grants";
import type {
  ConnectCommand,
  ConnectInvites,
  ConnectResult,
} from "@avazal/schema/chat/connections/connect";
import { type ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import type { Session } from "@avazal/schema/principal";
import { scopeList } from "@avazal/schema/providers/oauth-scope";
import { Context, Effect, Layer, Option } from "effect";
import {
  WriteContext,
  type WriteError,
  type Writer,
} from "../writes/write-context";
import { ChatTokens } from "./chat-tokens";

const unavailable = () =>
  new Rejected({
    reason: "Install Slack Connect for this workspace to continue",
  });
export class ChatConnectInvites extends Context.Tag(
  "@avazal/chat-sync/ChatConnectInvites"
)<
  ChatConnectInvites,
  {
    readonly list: (
      session: Session,
      workspaceId: ChatWorkspaceId,
      cursor?: string
    ) => Effect.Effect<ConnectInvites, WriteError>;
    readonly write: (
      session: Session,
      workspaceId: ChatWorkspaceId,
      command: ConnectCommand
    ) => Effect.Effect<ConnectResult, WriteError>;
  }
>() {}
export const ChatConnectInvitesLive = Layer.effect(
  ChatConnectInvites,
  Effect.gen(function* () {
    const context = yield* WriteContext;
    const grants = yield* ChatBotGrants;
    const connections = yield* Connections;
    const tokens = yield* ChatTokens;
    const credentials = (writer: Writer) =>
      Effect.gen(function* () {
        if (writer.viewer.workspace.provider !== "slack") {
          return yield* unavailable();
        }
        const stored = yield* grants.find(writer.viewer);
        if (Option.isNone(stored)) {
          return yield* new Rejected({
            reason: "Install Slack Connect for this workspace to continue",
            recovery: "installSlackConnect",
          });
        }
        const grant = stored.value;
        const botToken = yield* connections
          .accessToken({
            userId: grant.userId,
            providerId: grant.providerId,
            accountId: grant.providerAccountId,
          })
          .pipe(
            Effect.mapError((error) =>
              error._tag === "ConnectionNotFound"
                ? new Rejected({
                    reason: "Reconnect Slack Connect for this workspace",
                    recovery: "reconnectSlackConnect",
                  })
                : new Rejected({
                    reason:
                      "Could not retrieve Slack Connect access. Refresh to try again.",
                  })
            )
          );
        const actorToken = yield* tokens
          .accessToken(writer.viewer.accountId)
          .pipe(
            Effect.mapError((error) =>
              error._tag === "AuthRevoked"
                ? new Rejected({
                    reason: "Reconnect your Slack account to continue",
                    recovery: "reconnectSlack",
                  })
                : new Rejected({
                    reason:
                      "Could not retrieve your Slack access. Refresh to try again.",
                  })
            )
          );
        return {
          botToken,
          actorToken,
          teamId: ExternalId.make(writer.viewer.workspace.externalId),
          actorId: writer.viewer.memberId,
          installerId: ExternalId.make(grant.installerMemberId),
          scopes: scopeList(grant.scope),
        } satisfies ConnectCredentials;
      });
    return ChatConnectInvites.of({
      list: (session, workspaceId, cursor) =>
        Effect.gen(function* () {
          const writer = yield* context.inWorkspace(session, workspaceId);
          if (!writer.provider.connectInvites) {
            return yield* unavailable();
          }
          return yield* writer.guard(
            writer.provider.connectInvites(yield* credentials(writer), cursor)
          );
        }).pipe(Effect.withSpan("ChatConnectInvites.list")),
      write: (session, workspaceId, command) =>
        Effect.gen(function* () {
          const writer = yield* context.inWorkspace(session, workspaceId);
          if (!writer.provider.connectWrite) {
            return yield* unavailable();
          }
          return yield* writer.guard(
            writer.provider.connectWrite(yield* credentials(writer), command)
          );
        }).pipe(Effect.withSpan("ChatConnectInvites.write")),
    });
  })
);
