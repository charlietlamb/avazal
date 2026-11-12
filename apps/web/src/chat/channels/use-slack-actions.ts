import type { SidebarPage, ThreadPage } from "@avazal/schema/chat/api/read";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import {
  SetFollowing,
  SetMuted,
} from "@avazal/schema/desktop/slack/slack-personal-requests";
import { useQueryClient } from "@tanstack/react-query";
import {
  type SlackSession,
  useSlackMutation,
} from "@/chat/channels/use-slack-mutation";
import { chatKeys } from "@/chat/data/chat-keys";
import { sidebarQuery } from "@/chat/data/chat-queries";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { desktop } from "@/lib/desktop/desktop";

interface MuteVars {
  readonly conversationId: ConversationId;
  readonly externalId: ExternalId;
  readonly muted: boolean;
}

interface FollowVars {
  readonly conversationId: ConversationId;
  readonly externalId: ExternalId;
  readonly following: boolean;
  readonly rootId: ExternalId;
}

/* Mute and follow write through the desktop app's Slack session; elsewhere they link out. */
export function useSlackSession(): SlackSession | null {
  const { provider, workspaceId } = useChatDirectory();
  const call = desktop?.call;
  return call === undefined || provider !== "slack" || workspaceId === null
    ? null
    : { call, workspaceId };
}

export function useSetMuted(session: SlackSession) {
  const queryClient = useQueryClient();
  const sidebar = sidebarQuery(session.workspaceId).queryKey;
  return useSlackMutation<MuteVars>(session, {
    request: ({ externalId, muted }) =>
      new SetMuted({
        workspaceId: session.workspaceId,
        conversationId: externalId,
        muted,
      }),
    scope: () => [sidebar],
    patch: ({ conversationId, muted }) =>
      queryClient.setQueryData<SidebarPage>(
        sidebar,
        (page) =>
          page && {
            ...page,
            rows: page.rows.map((row) =>
              row.conversation.id === conversationId ? { ...row, muted } : row
            ),
          }
      ),
    failure: { id: "slack-mute", title: "Couldn't change mute in Slack" },
  });
}

export function useSetFollowing(session: SlackSession) {
  const queryClient = useQueryClient();
  const repliesKey = (vars: FollowVars) =>
    chatKeys.replies(session.workspaceId, vars.conversationId, vars.rootId);
  const follow = useSlackMutation<FollowVars>(session, {
    request: ({ externalId, following, rootId }) =>
      new SetFollowing({
        workspaceId: session.workspaceId,
        conversationId: externalId,
        rootId,
        following,
      }),
    scope: (vars) => [repliesKey(vars), chatKeys.threads(session.workspaceId)],
    patch: (vars) =>
      queryClient.setQueryData<ThreadPage>(repliesKey(vars), (page) =>
        page?.root.thread
          ? {
              ...page,
              root: {
                ...page.root,
                thread: { ...page.root.thread, following: vars.following },
              },
            }
          : page
      ),
    failure: {
      id: "slack-follow",
      title: "Couldn't change following in Slack",
    },
  });
  return { follow };
}
