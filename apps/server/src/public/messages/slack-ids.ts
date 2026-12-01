import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { Effect } from "effect";
import type { InternalClient } from "../internal-api";
import { expectTarget, unsupported } from "../target";

export const workspaceOf = (account: string | undefined) =>
  account?.startsWith("chws_")
    ? Effect.succeed(account as ChatWorkspaceId)
    : unsupported(
        "Pass account: a Slack workspace (chws_…) from accounts_list."
      );

export const conversationOf = (id: string) =>
  Effect.map(
    expectTarget(id, ["Conversation"], "a channel or DM (chcv_…)"),
    ({ conversationId }) => conversationId
  );

export const memberIdsOf = (ids: readonly string[]) =>
  Effect.forEach(ids, (id) =>
    Effect.map(
      expectTarget(id, ["SlackMember"], "a Slack member (chws_…@U…)"),
      ({ memberId }): ExternalId => memberId
    )
  );

export const workspaceIn = (
  api: InternalClient,
  anchor: ChatWorkspaceId | ConversationId
) =>
  anchor.startsWith("chws_")
    ? Effect.succeed(anchor as ChatWorkspaceId)
    : api.chatRead
        .conversation({ path: { conversationId: anchor as ConversationId } })
        .pipe(Effect.map(({ conversation }) => conversation.workspaceId));
