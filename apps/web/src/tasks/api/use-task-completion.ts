import type { WorkItem } from "@avazal/schema/tasks/work";
import type {
  WorkCompletion,
  WorkCompletionStatus,
} from "@avazal/schema/tasks/work-completion";
import { WorkCompletionRequestId } from "@avazal/schema/tasks/work-completion";
import type { WorkItemDetail } from "@avazal/schema/tasks/work-detail";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useTasksSelect } from "@/components/tasks/tasks-context";
import { POLL } from "@/data/policy";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { useReadRecovery } from "@/lib/network/use-read-recovery";
import { TaskWriteBlocked } from "@/tasks/api/task-write-blocked";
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
    select: (item) => item.completion,
    refetchInterval: (current) => {
      if (current.state.status === "error") {
        return false;
      }
      return pending(current.state.data?.completion.operation)
        ? POLL.pending
        : POLL.slow;
    },
  });
  const recovery = useReadRecovery(read, query.queryKey);
  const readable = read.isSuccess;
  const write = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: ({
      desired,
      repair,
    }: {
      readonly desired: boolean;
      readonly repair?: WorkCompletionRequestId;
    }) => {
      if (client.getQueryState(query.queryKey)?.status !== "success") {
        throw new TaskWriteBlocked("CompletionNotLoaded");
      }
      return requestWorkCompletion(work.id, {
        conversationId: ref.conversationId,
        requestId: WorkCompletionRequestId.make(crypto.randomUUID()),
        expectedVersion: read.data?.version ?? 0,
        desired,
        repair,
      });
    },
    onSuccess: (operation) => {
      if (client.getQueryState(query.queryKey)?.status === "error") {
        return;
      }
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
    onSettled: () => {
      if (client.getQueryState(query.queryKey)?.status !== "error") {
        return client.invalidateQueries({ queryKey: query.queryKey });
      }
    },
  });
  const submit = (desired: boolean, repair?: WorkCompletionRequestId) => {
    if (client.getQueryState(query.queryKey)?.status === "success") {
      write.mutate({ desired, repair });
    }
  };
  const status = recovery.accessLost ? undefined : read.data;
  const verified =
    status?.operation?.state === "verified" ? status.operation.id : undefined;
  const { conversationId, fileId } = ref;
  useEffect(() => {
    if (verified) {
      client
        .invalidateQueries({
          queryKey: tasksKey({ workspaceId, conversationId, fileId }),
          exact: true,
        })
        .catch(() => undefined);
    }
  }, [client, workspaceId, conversationId, fileId, verified]);
  if (read.isError) {
    return {
      read,
      completed: status?.completed,
      toggle: undefined,
      shown: true,
      label: recovery.retryLabel,
      supporting: undefined,
      state: "attention" as const,
      detail: "Couldn’t check completion. Try again.",
      action: { disabled: recovery.retryDisabled, run: recovery.retry },
    };
  }
  const view = status && display(status);
  const desired = view?.desired;
  const failed = write.isError;
  const operation = status?.operation;
  const requested =
    (readable && write.isPending ? write.variables : undefined)?.desired ??
    (readable && pending(operation) ? operation?.desired : undefined);
  return {
    read,
    completed: requested ?? status?.completed,
    toggle:
      readable && status?.writable && !write.isPending && !pending(operation)
        ? () => submit(!status.completed)
        : undefined,
    shown:
      failed ||
      view?.state === "pending" ||
      view?.state === "attention" ||
      (view?.state === "completed" &&
        (view.supporting !== undefined || operation?.changed === true)),
    label: failed ? "Retry" : view?.label,
    supporting: view?.supporting,
    state: view?.state,
    detail: failed ? "Couldn’t update completion. Try again." : view?.detail,
    action:
      readable && view?.label && desired !== undefined
        ? {
            disabled: write.isPending || !status?.writable,
            run: () => submit(desired, view.repair),
          }
        : undefined,
  };
}
