import type { SlackRequest } from "@avazal/schema/desktop/slack/slack-request";
import { queryOptions } from "@tanstack/react-query";
import type { SlackSession } from "@/chat/channels/use-slack-mutation";
import { askSlack } from "@/lib/desktop/ask-slack";

const SLACK_READ_STALE_MS = 60_000;

/* Reads Slack-only state through the desktop session, keyed by the request itself. */
export const slackQuery = <R extends SlackRequest>(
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
