import type { TaskSource } from "@avazal/schema/tasks/tasks";
import type { WorkItem } from "@avazal/schema/tasks/work";
import type {
  WorkCompletion,
  WorkCompletionStatus,
} from "@avazal/schema/tasks/work-completion";
import type { WorkItemDetail } from "@avazal/schema/tasks/work-detail";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useTasksSelect } from "@/components/tasks/tasks-context";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { tasksKey } from "@/tasks/api/tasks-queries";
import { requestWorkCompletion } from "@/tasks/api/work-completion";
import { workDetailQuery } from "@/tasks/api/work-detail";

const pending = (operation: WorkCompletion | null | undefined) =>
  operation?.state === "queued" ||
  operation?.state === "applying" ||
  operation?.inspecting === true;

const display = (status: WorkCompletionStatus) => {
  const { operation, completed, writable } = status;
  if (pending(operation)) {
    return {
      detail: operation?.desired ? "Completion pending" : "Reopening pending",
      supporting: "Syncing completion with the todo list.",
      state: "pending" as const,
      label: "",
    };
  }
  if (operation?.state === "failed" || operation?.state === "unknown") {
    return {
      detail: "Needs attention",
      supporting: writable
        ? "Avazal couldn’t verify the update. Check access and retry."
        : "This list is read-only. Check list access to try again.",
      state: "attention" as const,
      label: "Check access and retry",
      desired: operation.desired,
      repair: operation.id,
    };
  }
  if (completed) {
    return {
      detail: "Completed",
      supporting:
        operation?.state === "verified" && operation.pullNumber
          ? `Completed after #${operation.pullNumber} merged.`
          : undefined,
      state: "completed" as const,
      label: operation?.changed ? "Undo" : "Reopen",
      desired: false,
    };
  }
  return {
    detail: writable
      ? "Completion syncs to Slack."
      : "This list has no writable completion checkbox.",
    label: writable ? "Complete todo now" : "",
    desired: true,
  };
};

export function useTaskCompletion(work: WorkItem) {
  const ref = useTasksSelect((tasks) => tasks.source.ref);
  const { workspaceId } = useChatDirectory();
  const client = useQueryClient();
  const query = workDetailQuery(work.id, ref.conversationId);
  const read = useQuery({
    ...query,
    refetchInterval: (current) =>
      pending(current.state.data?.completion.operation) ? 1500 : 15_000,
  });
  const write = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: ({
      desired,
      repair,
    }: {
      readonly desired: boolean;
      readonly repair?: string;
    }) =>
      requestWorkCompletion(work.id, {
        conversationId: ref.conversationId,
        requestId: crypto.randomUUID(),
        expectedVersion: read.data?.completion.version ?? 0,
        desired,
        repair,
      }),
    onSuccess: (operation) => {
      client.setQueryData<WorkItemDetail>(query.queryKey, (item) =>
        item && item.completion.version < operation.version
          ? {
              ...item,
              completion: {
                ...item.completion,
                operation,
                version: operation.version,
              },
            }
          : item
      );
    },
    onSettled: () => client.invalidateQueries({ queryKey: query.queryKey }),
  });
  const status = read.data?.completion;
  const verified =
    status?.operation?.state === "verified" ? status.operation.id : undefined;
  const { conversationId, fileId } = ref;
  const task = read.data?.task;
  useEffect(() => {
    if (verified && task) {
      client.setQueryData<TaskSource>(
        tasksKey({ workspaceId, conversationId, fileId }),
        (source) =>
          source && {
            ...source,
            tasks: source.tasks.map((item) =>
              item.id === task.id ? task : item
            ),
          }
      );
    }
  }, [client, workspaceId, conversationId, fileId, verified, task]);
  const view = status && display(status);
  const desired = view?.desired;
  const failed = write.isError || read.isError;
  const operation = status?.operation;
  const requested =
    (write.isPending ? write.variables : undefined)?.desired ??
    (pending(operation) ? operation?.desired : undefined);
  return {
    read,
    completed: requested ?? status?.completed,
    toggle:
      status?.writable && !write.isPending && !pending(operation)
        ? () => write.mutate({ desired: !status.completed })
        : undefined,
    shown:
      failed ||
      view?.state === "pending" ||
      view?.state === "attention" ||
      (view?.state === "completed" &&
        (view.supporting !== undefined || operation?.changed === true)),
    label: view?.label,
    supporting: view?.supporting,
    state: view?.state,
    detail: failed ? "Couldn’t check completion. Try again." : view?.detail,
    action:
      view?.label && desired !== undefined
        ? {
            disabled: write.isPending || !status?.writable,
            run: () => write.mutate({ desired, repair: view.repair }),
          }
        : undefined,
  };
}
