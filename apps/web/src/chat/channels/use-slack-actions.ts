import type { SidebarPage, ThreadPage } from "@avazal/schema/chat/api/read";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  type DesktopCaller,
  runSlackAction,
} from "@/chat/channels/slack-action";
import { chatKeys } from "@/chat/data/chat-keys";
import { sidebarQuery } from "@/chat/data/chat-queries";
import { showChatFailure } from "@/components/chat/feedback/chat-toasts";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { optimisticMutation } from "@/data/mutate";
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

const failed = (id: string, title: string) => (error: unknown) =>
  showChatFailure(id, title, error instanceof Error ? error.message : "");

/* Mute and follow write through the desktop app's Slack session; elsewhere they link out. */
export function useSlackSession(): {
  readonly call: DesktopCaller;
  readonly workspaceId: ChatWorkspaceId;
} | null {
  const { provider, workspaceId } = useChatDirectory();
  const call = desktop?.call;
  return call === undefined || provider !== "slack" || workspaceId === null
    ? null
    : { call, workspaceId };
}

export function useSetMuted(
  session: NonNullable<ReturnType<typeof useSlackSession>>
) {
  const queryClient = useQueryClient();
  const sidebar = sidebarQuery(session.workspaceId).queryKey;
  const mutation = useMutation({
    ...optimisticMutation<MuteVars>(queryClient, {
      run: ({ externalId, muted }) =>
        runSlackAction(session.call, {
          _tag: "SetMuted",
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
    }),
    onError: failed("slack-mute", "Couldn't change mute in Slack"),
  });
  return (vars: MuteVars) => mutation.mutate(vars);
}

export function useSetFollowing(
  session: NonNullable<ReturnType<typeof useSlackSession>>
) {
  const queryClient = useQueryClient();
  const repliesKey = (vars: FollowVars) =>
    chatKeys.replies(session.workspaceId, vars.conversationId, vars.rootId);
  const mutation = useMutation({
    ...optimisticMutation<FollowVars>(queryClient, {
      run: ({ externalId, following, rootId }) =>
        runSlackAction(session.call, {
          _tag: "SetFollowing",
          workspaceId: session.workspaceId,
          conversationId: externalId,
          rootId,
          following,
        }),
      scope: (vars) => [
        repliesKey(vars),
        chatKeys.threads(session.workspaceId),
      ],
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
    }),
    onError: failed("slack-follow", "Couldn't change following in Slack"),
  });
  return { follow: (vars: FollowVars) => mutation.mutate(vars) };
}
