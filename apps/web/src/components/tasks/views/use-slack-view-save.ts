import type { SlackListViewTarget } from "@avazal/schema/desktop/slack/slack-list-requests";
import type { TaskSource, TaskView } from "@avazal/schema/tasks/tasks";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { showTodoToast } from "@/components/tasks/todo-toast";
import { optimisticMutation } from "@/data/mutate";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { type TaskSourceKey, tasksKey } from "@/tasks/api/tasks-queries";
import {
  columnsFor,
  differsFromSlack,
  slackShapeOf,
  type ViewTab,
  withSavedShape,
} from "@/tasks/views/list-views";

interface SaveVars {
  readonly saved: TaskView;
  readonly target: SlackListViewTarget;
}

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
  const toast = (title: string) =>
    showTodoToast({ id: `todo:view:${key.fileId}`, title });
  const mutation = useMutation(
    optimisticMutation<SaveVars, string>(queryClient, {
      meta: INLINE_ERRORS,
      run: ({ target, saved }) => {
        if (key.workspaceId === null) {
          return Promise.reject(new Error("No workspace"));
        }
        return backend.writeSlackListView({
          workspaceId: key.workspaceId,
          fileId: key.fileId,
          target,
          columns: columnsFor(source, tab),
          ...slackShapeOf(saved),
        });
      },
      scope: () => [sourceKey],
      patch: ({ target, saved }) => {
        if (target._tag !== "Update") {
          return;
        }
        queryClient.setQueryData<TaskSource>(
          sourceKey,
          (before) =>
            before && withSavedShape(before, target.viewId, slackShapeOf(saved))
        );
        reset(null);
      },
      failed: ({ target, saved }) => {
        if (target._tag === "Update") {
          reset(saved);
        }
        toast("Couldn't save the view to Slack");
      },
      succeeded: (viewId, { target }) => {
        if (target._tag === "Update") {
          toast("View saved in Slack");
          return;
        }
        reset(null);
        onCreated(viewId);
        toast("View added in Slack");
      },
    })
  );
  const save = (target: SlackListViewTarget) =>
    mutation.mutate({ target, saved: view });
  const writable = backend.canWriteSlackViews() && key.workspaceId !== null;
  return {
    changed: differsFromSlack(tab, view),
    discard: () => reset(null),
    saving: mutation.isPending,
    saveAsNew: (name: string) => save({ _tag: "Create", name }),
    saveToTab:
      tab.slack === null
        ? null
        : () => save({ _tag: "Update", viewId: tab.slack?.id ?? "" }),
    writable,
  };
}
