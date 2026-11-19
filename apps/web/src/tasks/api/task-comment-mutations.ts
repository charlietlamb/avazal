import { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import type { TaskComments } from "@avazal/schema/tasks/comments";
import {
  type InfiniteData,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { blankMessage } from "@/chat/messages/blank-message";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { failureNotice } from "@/components/chat/feedback/chat-toasts";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { snapshotOf } from "@/data/mutate";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { type TaskSourceKey, taskCommentsKey } from "@/tasks/api/tasks-queries";

interface CommentVars {
  readonly clientMessageId: string;
  readonly content: RichText;
  readonly draft: ChatMessage;
  readonly retry: boolean;
}

const withMessages = (
  comments: TaskComments,
  update: (messages: readonly ChatMessage[]) => readonly ChatMessage[]
): TaskComments => ({ ...comments, messages: update(comments.messages) });

export function useCommentOnTask(
  key: TaskSourceKey,
  itemId: ExternalId,
  service: string
) {
  const backend = useSurfacesBackend();
  const queryClient = useQueryClient();
  const { me, now } = useChatDirectory();
  const notice = failureNotice(service);
  const queryKey = taskCommentsKey(key, itemId);
  const patch = (
    update: (messages: readonly ChatMessage[]) => readonly ChatMessage[]
  ) =>
    queryClient.setQueryData<InfiniteData<TaskComments>>(
      queryKey,
      (comments) =>
        comments && {
          ...comments,
          pages: comments.pages.map((page, index) =>
            index === 0 ? withMessages(page, update) : page
          ),
        }
    );

  const mutation = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: async (vars: CommentVars): Promise<ChatMessage | null> => {
      const sent =
        key.workspaceId !== null &&
        (await backend.commentThroughDesktop(
          key.workspaceId,
          key.fileId,
          itemId,
          vars.content,
          vars.clientMessageId,
          vars.retry
        ));
      return sent
        ? null
        : backend.commentOnTask(
            key.conversationId,
            key.fileId,
            itemId,
            vars.content,
            vars.clientMessageId,
            vars.retry
          );
    },
    onMutate: async (vars) => {
      await snapshotOf<InfiniteData<TaskComments>>(queryClient, queryKey);
      patch((messages) => [...messages, vars.draft]);
    },
    onSuccess: (saved, vars) => {
      if (saved === null) {
        patch((messages) =>
          messages.filter((message) => message.id !== vars.draft.id)
        );
        queryClient
          .invalidateQueries({ queryKey, exact: true })
          .catch(() => undefined);
        return;
      }
      patch((messages) => {
        const other = messages.filter(
          (message) => message.id !== vars.draft.id
        );
        return other.some((message) => message.id === saved.id)
          ? other
          : [...other, saved];
      });
    },
    onError: async (_error, vars) => {
      patch((messages) =>
        messages.filter((message) => message.id !== vars.draft.id)
      );
      await queryClient
        .invalidateQueries({ queryKey, exact: true })
        .catch(() => undefined);
    },
  });

  return (content: RichText, clientMessageId: string, retry: boolean) =>
    mutation
      .mutateAsync({
        clientMessageId,
        content,
        retry,
        draft: blankMessage({
          conversationId: key.conversationId,
          id: ExternalId.make(`draft-${clientMessageId}`),
          sentAt: now,
          author:
            me === null
              ? { _tag: "Unknown" }
              : { _tag: "Member", memberId: me },
          content,
        }),
      })
      .catch((error: unknown) => {
        const comments =
          queryClient.getQueryData<InfiniteData<TaskComments>>(queryKey);
        if (
          comments?.pages.some((page) =>
            page.messages.some(
              (message) => message.clientMessageId === clientMessageId
            )
          )
        ) {
          return;
        }
        notice(`task:${itemId}:comment`, "Comment not posted", error);
        throw error;
      });
}
