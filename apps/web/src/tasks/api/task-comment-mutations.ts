import { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import type {
  TaskCommentAttempt,
  TaskComments,
} from "@avazal/schema/tasks/comments";
import {
  type InfiniteData,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import {
  sendFailureStatus,
  unconfirmedWrite,
} from "@/chat/composer/sending/send-failure";
import { blankMessage } from "@/chat/messages/blank-message";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { failureNotice } from "@/components/chat/feedback/chat-toasts";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { snapshotOf } from "@/data/mutate";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { TaskWriteBlocked } from "@/tasks/api/task-write-blocked";
import { type TaskSourceKey, taskCommentsKey } from "@/tasks/api/tasks-queries";

interface CommentVars {
  readonly attempt: TaskCommentAttempt;
  readonly content: RichText;
  readonly draft: ChatMessage;
}

export type TaskCommentOutcome = "sent" | "rejected" | "unknown";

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
  const readable = () =>
    queryClient.getQueryState(queryKey)?.status === "success";
  const assertReadable = () => {
    if (!readable()) {
      throw (
        queryClient.getQueryState(queryKey)?.error ??
        new TaskWriteBlocked("CommentsNotLoaded")
      );
    }
  };
  const patch = (
    update: (messages: readonly ChatMessage[]) => readonly ChatMessage[]
  ) => {
    if (!readable()) {
      return;
    }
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
  };

  const invalidate = () => {
    if (readable()) {
      return queryClient
        .invalidateQueries({ queryKey, exact: true })
        .catch(() => undefined);
    }
  };

  const mutation = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: async (vars: CommentVars): Promise<ChatMessage | null> => {
      assertReadable();
      const sent =
        key.workspaceId !== null &&
        (await backend.commentThroughDesktop(
          key.workspaceId,
          key.fileId,
          itemId,
          vars.content,
          vars.attempt.clientMessageId,
          vars.attempt.retry
        ));
      if (sent) {
        return null;
      }
      assertReadable();
      return backend.commentOnTask(
        key.conversationId,
        key.fileId,
        itemId,
        vars.content,
        vars.attempt
      );
    },
    onMutate: async (vars) => {
      assertReadable();
      await snapshotOf<InfiniteData<TaskComments>>(queryClient, queryKey);
      assertReadable();
      patch((messages) => [...messages, vars.draft]);
    },
    onSuccess: (saved, vars) => {
      if (!readable()) {
        return;
      }
      if (saved === null) {
        patch((messages) =>
          messages.filter((message) => message.id !== vars.draft.id)
        );
        invalidate();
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
    onError: async (error, vars) => {
      if (!readable()) {
        return;
      }
      patch((messages) =>
        messages.filter((message) => message.id !== vars.draft.id)
      );
      if (unconfirmedWrite(error) === null) {
        await invalidate();
      }
    },
  });

  return (
    content: RichText,
    attempt: TaskCommentAttempt
  ): Promise<TaskCommentOutcome> => {
    if (!readable()) {
      return Promise.resolve("rejected");
    }
    return mutation
      .mutateAsync({
        attempt,
        content,
        draft: blankMessage({
          conversationId: key.conversationId,
          id: ExternalId.make(`draft-${attempt.clientMessageId}`),
          sentAt: now,
          author:
            me === null
              ? { _tag: "Unknown" }
              : { _tag: "Member", memberId: me },
          content,
        }),
      })
      .then(
        () => "sent",
        (error: unknown) => {
          const status = sendFailureStatus(error, service)._tag;
          const comments =
            queryClient.getQueryData<InfiniteData<TaskComments>>(queryKey);
          if (
            status === "Unsynced" ||
            comments?.pages.some((page) =>
              page.messages.some(
                (message) => message.clientMessageId === attempt.clientMessageId
              )
            )
          ) {
            return "sent";
          }
          const outcome = status === "Unconfirmed" ? "unknown" : "rejected";
          notice(
            `task:${itemId}:comment`,
            outcome === "unknown"
              ? "Comment not confirmed"
              : "Comment not posted",
            error
          );
          return outcome;
        }
      );
  };
}
