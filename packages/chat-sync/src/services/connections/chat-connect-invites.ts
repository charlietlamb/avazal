import { Rejected } from "@avazal/chat/domain/errors";
import type { ConnectCredentials } from "@avazal/chat/ports/chat-provider-types";
import type {
  ConnectCommand,
  ConnectInvites,
  ConnectResult,
} from "@avazal/schema/chat/connections/connect";
import { type ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import type { Session } from "@avazal/schema/principal";
import { scopeList } from "@avazal/schema/providers/oauth-scope";
import { Context, Effect, Layer } from "effect";
import {
  WriteContext,
  type WriteError,
  type Writer,
} from "../writes/write-context";
import { makeBotCredentials } from "./bot-token";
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
    const botCredentials = yield* makeBotCredentials;
    const tokens = yield* ChatTokens;
    const credentials = (writer: Writer) =>
      Effect.gen(function* () {
        if (writer.viewer.workspace.provider !== "slack") {
          return yield* unavailable();
        }
        const { grant, token: botToken } = yield* botCredentials(writer.viewer);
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
