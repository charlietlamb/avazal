import type { ReadAllResponse } from "@avazal/schema/chat/api/realtime";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ActivityStop } from "@/chat/activity/activity-stops";
import { useReadStop } from "@/chat/activity/use-read-stop";
import { markWorkspaceRead } from "@/chat/api/chat-write-api";
import { useSlackSession } from "@/chat/channels/use-slack-actions";
import type { SlackSession } from "@/chat/channels/use-slack-mutation";
import { chatKeys } from "@/chat/data/chat-keys";
import { invalidateChat } from "@/chat/data/invalidate-chat";
import { mirrorThreadRead } from "@/chat/messages/mirror-thread-read";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { MISSING_INLINE } from "@/errors/error-policy";
import { ApiError } from "@/lib/network/api";

const READ_NOTICE = "workspace-read";

const mirrorThreads = async (
  session: SlackSession,
  threads: ReadAllResponse["threads"]
) => {
  for (const thread of threads) {
    await mirrorThreadRead(session, thread);
  }
};

export function useMarkWorkspaceRead(unread: readonly ActivityStop[]) {
  const { workspaceId } = useChatDirectory();
  const session = useSlackSession();
  const read = useReadStop();
  const queryClient = useQueryClient();
  const mutationKey = [...chatKeys.workspace(workspaceId), "read-all"];
  const { mutate } = useMutation({
    mutationKey,
    meta: MISSING_INLINE,
    mutationFn: ({
      workspace,
    }: {
      readonly workspace: ChatWorkspaceId;
      readonly loaded: readonly ActivityStop[];
    }) => markWorkspaceRead(workspace),
    onError: (error, { workspace, loaded }) => {
      if (
        !(
          error instanceof ApiError &&
          error.status === 404 &&
          error.body === null
        ) ||
        workspace !== workspaceId
      ) {
        toast.error({ id: READ_NOTICE, title: "Couldn’t mark all as read" });
        return;
      }
      for (const stop of loaded) {
        read(stop);
      }
      toast.success({
        id: READ_NOTICE,
        title:
          loaded.length === 0
            ? "No loaded unread items in this filter"
            : "Marking only loaded items in this filter as read",
      });
    },
    onSuccess: ({ conversationsFailed, threads }, { workspace }) => {
      if (conversationsFailed) {
        toast.error({
          id: READ_NOTICE,
          title: "Some conversations are still unread",
          detail: "Slack couldn’t mark them as read. Try again.",
        });
      }
      if (session !== null && session.workspaceId === workspace) {
        mirrorThreads(session, threads).catch(() => undefined);
      }
    },
    onSettled: (result, _error, { workspace }) =>
      result === undefined
        ? undefined
        : Promise.all([
            invalidateChat(queryClient, chatKeys.sidebar(workspace)),
            invalidateChat(queryClient, chatKeys.messages(workspace)),
            invalidateChat(queryClient, chatKeys.replies(workspace)),
            invalidateChat(queryClient, chatKeys.activity(workspace)),
            invalidateChat(queryClient, chatKeys.threads(workspace)),
          ]),
  });

  return () => {
    if (workspaceId === null) {
      return false;
    }
    if (queryClient.isMutating({ mutationKey, exact: true }) === 0) {
      mutate({ workspace: workspaceId, loaded: unread });
    }
    return true;
  };
}
