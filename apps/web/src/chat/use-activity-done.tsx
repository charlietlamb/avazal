import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import {
  type ActivityDoneKey,
  type ActivityDonePage,
  type DoneIndex,
  doneIndex,
} from "@avazal/schema/chat-saved";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { withDone, withoutDone } from "@/chat/activity-done-cache";
import { workspaceKey } from "@/chat/chat-queries";
import { showChatFailure } from "@/chat/chat-toasts";
import { useSavedBackend } from "@/chat/saved-backend";
import { activityDoneQuery } from "@/chat/saved-queries";
import { ActionToast } from "@/components/mail/action-toast";
import { panelToasts } from "@/mail/panel-toasts";

const DONE_TOAST_MS = 6000;

interface DoneRequest {
  readonly done: boolean;
  readonly key: ActivityDoneKey;
}

export interface ActivityDoneState {
  readonly done: DoneIndex;
  readonly markDone: (key: ActivityDoneKey, label: string) => void;
}

const toastId = (key: ActivityDoneKey) =>
  `activity-done:${key.conversationId}:${key.messageId}`;

export function useActivityDone(
  workspaceId: ChatWorkspaceId | null
): ActivityDoneState {
  const backend = useSavedBackend();
  const queryClient = useQueryClient();
  const query = activityDoneQuery(workspaceId, backend);
  const { data } = useQuery(query);
  const mutation = useMutation({
    mutationFn: async ({ done, key }: DoneRequest) => {
      if (done) {
        await backend.markActivityDone(key);
        return;
      }
      await backend.undoActivityDone(key);
    },
    onMutate: async ({ done, key }) => {
      await queryClient.cancelQueries({ queryKey: query.queryKey });
      const previous = queryClient.getQueryData<ActivityDonePage>(
        query.queryKey
      );
      queryClient.setQueryData(
        query.queryKey,
        done ? withDone(previous, key, new Date()) : withoutDone(previous, key)
      );
      return { previous };
    },
    onError: (_error, { done }, context) => {
      queryClient.setQueryData(query.queryKey, context?.previous);
      showChatFailure(
        "activity-done-failed",
        done ? "Couldn't mark done" : "Couldn't undo"
      );
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: query.queryKey }),
        queryClient.invalidateQueries({
          queryKey: [...workspaceKey(workspaceId), "activity"],
        }),
      ]),
  });
  const markDone = (key: ActivityDoneKey, label: string) => {
    const id = toastId(key);
    const undo = () => {
      panelToasts.dismiss(id);
      mutation.mutate({ done: false, key });
    };
    mutation.mutate({ done: true, key });
    panelToasts.show(
      {
        id,
        render: () => (
          <ActionToast onUndo={undo} subject={label} title="Done" />
        ),
        undo: { run: undo, until: Date.now() + DONE_TOAST_MS },
      },
      DONE_TOAST_MS
    );
  };
  return { done: doneIndex(data?.items ?? []), markDone };
}
