import type { SlackListViewTarget } from "@avazal/schema/desktop/slack/slack-list-requests";
import type { TaskSource, TaskView } from "@avazal/schema/tasks/tasks";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { showTodoToast } from "@/components/tasks/todo-toast";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { type TaskSourceKey, tasksKey } from "@/tasks/api/tasks-queries";
import {
  columnsFor,
  differsFromSlack,
  slackShapeOf,
  type ViewTab,
  withSavedShape,
} from "@/tasks/views/list-views";

/* Saves the filters and sorts on screen into a Slack view, the way Slack's own Save and Save as new view do. */
export function useSlackViewSave({
  key,
  onCreated,
  reset,
  source,
  tab,
  view,
}: {
  readonly key: TaskSourceKey;
  readonly onCreated: (viewId: string) => void;
  readonly reset: (view: TaskView | null) => void;
  readonly source: TaskSource;
  readonly tab: ViewTab;
  readonly view: TaskView;
}) {
  const backend = useSurfacesBackend();
  const queryClient = useQueryClient();
  const sourceKey = tasksKey(key);
  const mutation = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: (target: SlackListViewTarget) => {
      if (key.workspaceId === null) {
        return Promise.reject(new Error("No workspace"));
      }
      return backend.writeSlackListView({
        workspaceId: key.workspaceId,
        fileId: key.fileId,
        target,
        columns: columnsFor(source, tab),
        ...slackShapeOf(view),
      });
    },
    onMutate: async (target) => {
      await queryClient.cancelQueries({ queryKey: sourceKey });
      const before = queryClient.getQueryData<TaskSource>(sourceKey);
      if (target._tag === "Update" && before !== undefined) {
        queryClient.setQueryData(
          sourceKey,
          withSavedShape(before, target.viewId, slackShapeOf(view))
        );
        reset(null);
      }
      return { before, saved: view };
    },
    onError: (_error, target, context) => {
      if (context?.before !== undefined) {
        queryClient.setQueryData(sourceKey, context.before);
      }
      if (target._tag === "Update" && context !== undefined) {
        reset(context.saved);
      }
      showTodoToast({
        id: `todo:view:${key.fileId}`,
        title: "Couldn't save the view to Slack",
      });
    },
    onSuccess: async (viewId, target) => {
      await queryClient.invalidateQueries({ queryKey: sourceKey });
      if (target._tag === "Create") {
        reset(null);
        onCreated(viewId);
      }
      showTodoToast({
        id: `todo:view:${key.fileId}`,
        title:
          target._tag === "Create"
            ? "View added in Slack"
            : "View saved in Slack",
      });
    },
  });
  const writable = backend.canWriteSlackViews() && key.workspaceId !== null;
  return {
    changed: differsFromSlack(tab, view),
    discard: () => reset(null),
    saving: mutation.isPending,
    saveAsNew: (name: string) => mutation.mutate({ _tag: "Create", name }),
    saveToTab:
      tab.slack === null
        ? null
        : () =>
            mutation.mutate({
              _tag: "Update",
              viewId: tab.slack?.id ?? "",
            }),
    writable,
  };
}
