import type { Task } from "@avazal/schema/tasks/tasks";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useTasks } from "@/components/tasks/tasks-context";
import { showTodoToast } from "@/components/tasks/todo-toast";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { tasksKey } from "@/tasks/api/tasks-queries";
import { type ItemDraft, lastList } from "@/tasks/new-item/item-draft";
import { hasLinks, linkItem } from "@/tasks/new-item/link-item";

interface CreateItem {
  readonly andOpen: boolean;
  readonly draft: ItemDraft;
  readonly values: Task["values"];
}

export function useCreateItem() {
  const { create, open, source } = useTasks("create", "open", "source");
  const { workspaceId } = useChatDirectory();
  const client = useQueryClient();
  const { ref } = source;
  const settle = async (task: Task, { andOpen, draft }: CreateItem) => {
    const linked = await linkItem(task.work, draft, ref.conversationId);
    if (!linked) {
      showTodoToast({
        id: `todo:links:${task.id}`,
        title: "Item created, but a link didn’t save",
      });
    }
    if (andOpen || !linked) {
      open(task.id);
    }
    if (hasLinks(draft)) {
      await client.invalidateQueries({
        queryKey: tasksKey({ workspaceId, ...ref }),
        exact: true,
      });
    }
  };
  return useMutation({
    meta: INLINE_ERRORS,
    mutationFn: ({ values }: CreateItem) => create(values),
    onSuccess: (task, item) => {
      lastList.set({ conversationId: ref.conversationId, fileId: ref.fileId });
      settle(task, item).catch(() => undefined);
    },
  });
}
