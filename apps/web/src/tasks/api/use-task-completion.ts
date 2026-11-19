import type { WorkItem } from "@avazal/schema/tasks/work";
import type {
  WorkCompletion,
  WorkCompletionStatus,
} from "@avazal/schema/tasks/work-completion";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useTasks } from "@/components/tasks/tasks-context";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { tasksKey } from "@/tasks/api/tasks-queries";
import {
  requestWorkCompletion,
  workCompletionQuery,
} from "@/tasks/api/work-completion";

const pending = (operation: WorkCompletion | null | undefined) =>
  operation?.state === "queued" ||
  operation?.state === "applying" ||
  operation?.inspecting === true;

const display = (status: WorkCompletionStatus) => {
  const { operation, completed, writable } = status;
  if (pending(operation)) {
    return {
      detail: operation?.desired ? "Completion pending" : "Reopening pending",
      label: "",
    };
  }
  if (operation?.state === "failed" || operation?.state === "unknown") {
    return {
      detail: "Needs attention",
      label: "Check access and retry",
      desired: operation.desired,
      repair: operation.id,
    };
  }
  if (completed) {
    const detail =
      operation?.state === "verified" && operation.pullNumber
        ? `Completed after #${operation.pullNumber} merged`
        : "Completed";
    return {
      detail,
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
  const {
    source: { ref },
  } = useTasks();
  const { workspaceId } = useChatDirectory();
  const client = useQueryClient();
  const query = workCompletionQuery(work.id, ref.conversationId);
  const read = useQuery({
    ...query,
    refetchInterval: (current) =>
      pending(current.state.data?.operation) ? 1500 : 15_000,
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
        expectedVersion: read.data?.version ?? 0,
        desired,
        repair,
      }),
    onSuccess: (operation) => {
      client.setQueryData<WorkCompletionStatus>(query.queryKey, (status) =>
        status && status.version < operation.version
          ? { ...status, operation, version: operation.version }
          : status
      );
    },
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: query.queryKey }),
        client.invalidateQueries({
          queryKey: tasksKey({ workspaceId, ...ref }),
          exact: true,
        }),
      ]),
  });
  const status = read.data;
  const verified =
    status?.operation?.state === "verified" ? status.operation.id : undefined;
  useEffect(() => {
    if (verified) {
      client
        .invalidateQueries({
          queryKey: tasksKey({ workspaceId, ...ref }),
          exact: true,
        })
        .catch(() => undefined);
    }
  }, [client, workspaceId, ref, verified]);
  const view = status && display(status);
  const desired = view?.desired;
  return {
    read,
    label: view?.label,
    detail:
      write.isError || read.isError
        ? "Couldn’t check completion. Try again."
        : view?.detail,
    action:
      view?.label && desired !== undefined
        ? {
            disabled: write.isPending || !status?.writable,
            run: () => write.mutate({ desired, repair: view.repair }),
          }
        : undefined,
  };
}
