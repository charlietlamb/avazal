import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { ReadAgentMembers } from "@avazal/schema/desktop/slack/slack-channel-requests";
import { ListCommands } from "@avazal/schema/desktop/slack/slack-command-requests";
import { ReadTimeZone } from "@avazal/schema/desktop/slack/slack-personal-requests";
import type { SlackRequest } from "@avazal/schema/desktop/slack/slack-request";
import { queryOptions, skipToken } from "@tanstack/react-query";
import type { SlackSession } from "@/chat/channels/use-slack-mutation";
import { askSlack } from "@/lib/desktop/ask-slack";

const SLACK_READ_STALE_MS = 60_000;

/* Reads Slack-only state through the desktop session, keyed by the request itself. */
const slackQuery = <R extends SlackRequest>(
  session: SlackSession,
  request: R
) =>
  queryOptions({
    queryKey: [
      "chat",
      session.workspaceId,
      "slack",
      request._tag,
      { ...request },
    ],
    queryFn: () => askSlack(session.call, request),
    staleTime: SLACK_READ_STALE_MS,
    retry: false,
    meta: { inlineErrors: true },
  });

type ChannelRead<R extends SlackRequest> = new (target: {
  readonly workspaceId: string;
  readonly conversationId: ExternalId;
}) => R;

export const channelSlackQuery = <R extends SlackRequest>(
  session: SlackSession,
  conversation: Conversation,
  Read: ChannelRead<R>
) =>
  slackQuery(
    session,
    new Read({
      workspaceId: session.workspaceId,
      conversationId: conversation.externalId,
    })
  );

type WorkspaceRead<R extends SlackRequest> = (new (target: {
  readonly workspaceId: string;
}) => R) & { readonly _tag: R["_tag"] };

/* Workspace-wide reads only the desktop session can answer; elsewhere they stay idle. */
const workspaceSlackQuery = <R extends SlackRequest>(
  session: SlackSession | null,
  Read: WorkspaceRead<R>
) =>
  queryOptions({
    queryKey: ["chat", session?.workspaceId ?? null, "slack", Read._tag],
    queryFn:
      session === null
        ? skipToken
        : () =>
            askSlack(
              session.call,
              new Read({ workspaceId: session.workspaceId })
            ),
    staleTime: SLACK_READ_STALE_MS,
    retry: false,
    meta: { inlineErrors: true },
  });

/* Slack only says which bots it shows as agents to the desktop session. */
export const agentMembersQuery = (session: SlackSession | null) =>
  workspaceSlackQuery(session, ReadAgentMembers);

export const slackCommandsQuery = (session: SlackSession | null) =>
  workspaceSlackQuery(session, ListCommands);

export const timeZoneQuery = (session: SlackSession | null) =>
  workspaceSlackQuery(session, ReadTimeZone);
