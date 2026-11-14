import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { SlackRequest } from "@avazal/schema/desktop/slack/slack-request";
import { queryOptions } from "@tanstack/react-query";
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
