import { ChatRejected } from "@avazal/schema/chat/api/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import type {
  FieldValue,
  Task,
  TaskField,
  TaskFilesAttach,
  TaskSource,
} from "@avazal/schema/tasks/tasks";
import { ClaimHeld } from "@avazal/schema/tasks/todo-fields";
import {
  type Mutation,
  type QueryClient,
  useMutationState,
  useQueryClient,
} from "@tanstack/react-query";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { showTodoToast } from "@/components/tasks/todo-toast";
import { snapshotOf } from "@/data/mutate";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { apiErrorBody } from "@/lib/network/api";
import { replaceById } from "@/lib/replace-by-id";
import { claimOf, pickOf } from "@/tasks/agents/agent-claim";
import { taskDeleteMutation } from "@/tasks/api/task-delete-mutation";
import {
  type TaskSourceKey,
  taskActivityKey,
  tasksKey,
} from "@/tasks/api/tasks-queries";
import { useQuietMutation } from "@/tasks/api/use-quiet-mutation";
import { cellKey } from "@/tasks/cells/cell-focus";
import { sameValue } from "@/tasks/cells/value-input";
import { createdTodo } from "@/tasks/todo-places";

const claimHeld = apiErrorBody(ClaimHeld);
const handoffRejected = apiErrorBody(ChatRejected);

interface ValueVars {
  readonly fieldId: string;
  readonly itemId: ExternalId;
  readonly value: FieldValue;
}

const agentPickKey = (key: TaskSourceKey) =>
  [...tasksKey(key), "agent-pick"] as const;

const startingCell = ({ state }: Mutation) => {
  const vars = state.variables as ValueVars | undefined;
  return vars !== undefined && claimOf(vars.value)?.mode === "start"
    ? cellKey(vars.itemId, vars.fieldId)
    : null;
};

export interface AttachVars extends TaskFilesAttach {
  readonly itemId: ExternalId;
}

interface CreateVars {
  readonly draftId: ExternalId;
  readonly values: Values;
}

type Values = Task["values"];

type ValueNotice = (
  id: string,
  title: string,
  error: unknown,
  vars: ValueVars
) => void;

interface ValueContext {
  readonly before: FieldValue | undefined;
  readonly field: string | undefined;
}

const mapTasks = (
  source: TaskSource,
  update: (tasks: readonly Task[]) => readonly Task[]
): TaskSource => ({ ...source, tasks: update(source.tasks) });

const replaceTask = (id: ExternalId, next: Task) => (tasks: readonly Task[]) =>
  replaceById(tasks, id, () => next);

const withValue = (
  values: Values,
  fieldId: string,
  value: FieldValue | undefined
): Values => {
  if (value !== undefined) {
    return { ...values, [fieldId]: value };
  }
  const { [fieldId]: _removed, ...rest } = values;
  return rest;
};

const draftTask = (id: ExternalId, values: Values): Task => ({
  id,
  values,
  createdAt: null,
  createdBy: null,
  updatedAt: null,
  comments: null,
  position: null,
  viewPositions: {},
});

export const taskSourceCache = (
  queryClient: QueryClient,
  key: TaskSourceKey
) => {
  const queryKey = tasksKey(key);
  return {
    queryKey,
    current: () => snapshotOf<TaskSource>(queryClient, queryKey),
    patch: (update: (tasks: readonly Task[]) => readonly Task[]) =>
      queryClient.setQueryData<TaskSource>(
        queryKey,
        (source) => source && mapTasks(source, update)
      ),
    patchFields: (
      update: (fields: readonly TaskField[]) => readonly TaskField[]
    ) =>
      queryClient.setQueryData<TaskSource>(
        queryKey,
        (source) => source && { ...source, fields: update(source.fields) }
      ),
    reconcile: () => {
      queryClient
        .invalidateQueries({ queryKey, exact: true })
        .catch(() => undefined);
    },
  };
};

const setField =
  (vars: ValueVars, value: FieldValue | undefined) => (task: Task) =>
    task.id === vars.itemId
      ? { ...task, values: withValue(task.values, vars.fieldId, value) }
      : task;

const showsEdit = (vars: ValueVars, task: Task) => {
  const shown = task.values[vars.fieldId];
  return shown !== undefined && sameValue(shown, vars.value);
};

export const taskValueMutation = (
  queryClient: QueryClient,
  key: TaskSourceKey,
  run: (vars: ValueVars) => Promise<Task>,
  notice: ValueNotice
) => {
  const cache = taskSourceCache(queryClient, key);
  return {
    meta: INLINE_ERRORS,
    mutationFn: run,
    onMutate: async (vars: ValueVars): Promise<ValueContext> => {
      const source = await cache.current();
      const before = source?.tasks.find((task) => task.id === vars.itemId)
        ?.values[vars.fieldId];
      cache.patch((tasks) => tasks.map(setField(vars, vars.value)));
      return {
        before,
        field: source?.fields.find((field) => field.id === vars.fieldId)?.name,
      };
    },
    onSuccess: (saved: Task) => {
      cache.patch(replaceTask(saved.id, saved));
      queryClient
        .invalidateQueries({ queryKey: taskActivityKey(key, saved.id) })
        .catch(() => undefined);
    },
    onError: (
      error: unknown,
      vars: ValueVars,
      context: ValueContext | undefined
    ) => {
      cache.patch((tasks) =>
        tasks.map((task) =>
          showsEdit(vars, task) ? setField(vars, context?.before)(task) : task
        )
      );
      cache.reconcile();
      notice(
        `task:${vars.itemId}:${vars.fieldId}`,
        `Couldn't save ${context?.field ?? "the item"}`,
        error,
        vars
      );
    },
  };
};

export const taskCreateMutation = (
  queryClient: QueryClient,
  key: TaskSourceKey,
  run: (vars: CreateVars) => Promise<Task>
) => {
  const cache = taskSourceCache(queryClient, key);
  return {
    meta: INLINE_ERRORS,
    mutationFn: run,
    onMutate: async (vars: CreateVars) => {
      await cache.current();
      cache.patch((tasks) => [...tasks, draftTask(vars.draftId, vars.values)]);
    },
    onSuccess: (saved: Task, vars: CreateVars) =>
      cache.patch(replaceTask(vars.draftId, saved)),
    onError: (_error: unknown, vars: CreateVars) => {
      cache.patch((tasks) => tasks.filter((task) => task.id !== vars.draftId));
      cache.reconcile();
    },
  };
};

export function useTaskMutations(key: TaskSourceKey) {
  const backend = useSurfacesBackend();
  const queryClient = useQueryClient();
  const setValue = useQuietMutation(
    taskValueMutation(
      queryClient,
      key,
      (vars) =>
        backend.updateTask(key.conversationId, key.fileId, vars.itemId, {
          fieldId: vars.fieldId,
          value: vars.value,
        }),
      (id, title, _error, vars) =>
        showTodoToast({
          action: { label: "Retry", run: () => setValue.mutate(vars) },
          duration: Number.POSITIVE_INFINITY,
          id,
          title,
        })
    )
  );
  const mutationKey = agentPickKey(key);
  const pendingPicks = { mutationKey, exact: true, status: "pending" } as const;
  const pendingAgentStarts = useMutationState({
    filters: pendingPicks,
    select: startingCell,
  });
  const pickAgent = (vars: ValueVars): void => {
    const cell = cellKey(vars.itemId, vars.fieldId);
    if (
      queryClient.isMutating({
        ...pendingPicks,
        predicate: (mutation) => startingCell(mutation) === cell,
      }) === 0
    ) {
      pick.mutate(vars);
    }
  };
  const pick = useQuietMutation({
    mutationKey,
    ...taskValueMutation(
      queryClient,
      key,
      (vars) =>
        backend.pickAgent(
          key.conversationId,
          key.fileId,
          vars.itemId,
          pickOf(vars.value)
        ),
      (id, title, error, vars) => {
        const held = claimHeld(error);
        const rejected = handoffRejected(error);
        showTodoToast({
          ...(held === null && rejected === null
            ? { action: { label: "Retry", run: () => pickAgent(vars) } }
            : {}),
          duration: Number.POSITIVE_INFINITY,
          id,
          title:
            held === null
              ? (rejected?.reason ?? title)
              : `${held.holder} has this item`,
        });
      }
    ),
  });
  const create = useQuietMutation(
    taskCreateMutation(queryClient, key, (vars) =>
      backend.createTask(key.conversationId, key.fileId, {
        values: vars.values,
      })
    )
  );
  const remove = useQuietMutation(
    taskDeleteMutation(queryClient, key, (itemId) =>
      backend.deleteTask(key.conversationId, key.fileId, itemId)
    )
  );
  const attach = useQuietMutation({
    meta: INLINE_ERRORS,
    mutationFn: ({ itemId, ...files }: AttachVars) =>
      backend.attachTaskFiles(key.conversationId, key.fileId, itemId, files),
    onSuccess: (saved: Task) =>
      taskSourceCache(queryClient, key).patch(replaceTask(saved.id, saved)),
  });
  return {
    remove: remove.mutateAsync,
    attachFiles: (vars: AttachVars) => attach.mutateAsync(vars),
    setValue: (vars: ValueVars) => setValue.mutate(vars),
    pendingAgentStarts,
    pickAgent,
    create: (values: Values) => {
      const draftId = ExternalId.make(`draft-${crypto.randomUUID()}`);
      createdTodo.set({ fileId: key.fileId, itemId: draftId });
      return create.mutateAsync({ draftId, values });
    },
  };
}
