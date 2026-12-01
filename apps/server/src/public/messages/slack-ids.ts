import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { Effect } from "effect";
import { expectTarget, unsupported } from "../target";

export const workspaceOf = (account: string | undefined) =>
  account?.startsWith("chws_")
    ? Effect.succeed(account as ChatWorkspaceId)
    : unsupported("Pass account: a Slack workspace (chws_…) from accounts_list.");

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
