import { ExternalId } from "@avazal/schema/chat-ids";
import { FieldValue, type Task, type TaskSource } from "@avazal/schema/tasks";
import {
  type QueryClient,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { Schema } from "effect";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { failureNotice, snapshotOf } from "@/chat/surfaces-mutations";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { type TaskSourceKey, tasksKey } from "@/tasks/tasks-queries";

interface ValueVars {
  readonly fieldId: string;
  readonly itemId: ExternalId;
  readonly value: FieldValue;
}

interface CreateVars {
  readonly draftId: ExternalId;
  readonly values: Values;
}

type Values = Task["values"];

const sameValue = Schema.equivalence(FieldValue);

type Notice = (id: string, title: string, error: unknown) => void;

const mapTasks = (
  source: TaskSource,
  update: (tasks: readonly Task[]) => readonly Task[]
): TaskSource => ({ ...source, tasks: update(source.tasks) });

const replaceTask = (id: ExternalId, next: Task) => (tasks: readonly Task[]) =>
  tasks.map((task) => (task.id === id ? next : task));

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
});

const taskSourceCache = (queryClient: QueryClient, key: TaskSourceKey) => {
  const queryKey = tasksKey(key);
  return {
    current: () => snapshotOf<TaskSource>(queryClient, queryKey),
    patch: (update: (tasks: readonly Task[]) => readonly Task[]) =>
      queryClient.setQueryData<TaskSource>(
        queryKey,
        (source) => source && mapTasks(source, update)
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
  notice: Notice
) => {
  const cache = taskSourceCache(queryClient, key);
  return {
    meta: INLINE_ERRORS,
    mutationFn: run,
    onMutate: async (vars: ValueVars) => {
      const before = (await cache.current())?.tasks.find(
        (task) => task.id === vars.itemId
      )?.values[vars.fieldId];
      cache.patch((tasks) => tasks.map(setField(vars, vars.value)));
      return { before };
    },
    onSuccess: (saved: Task) => cache.patch(replaceTask(saved.id, saved)),
    onError: (
      error: unknown,
      vars: ValueVars,
      context: { readonly before: FieldValue | undefined } | undefined
    ) => {
      cache.patch((tasks) =>
        tasks.map((task) =>
          showsEdit(vars, task) ? setField(vars, context?.before)(task) : task
        )
      );
      cache.reconcile();
      notice(`task:${vars.itemId}:${vars.fieldId}`, "Not saved", error);
    },
  };
};

export const taskCreateMutation = (
  queryClient: QueryClient,
  key: TaskSourceKey,
  run: (vars: CreateVars) => Promise<Task>,
  notice: Notice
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
    onError: (error: unknown, vars: CreateVars) => {
      cache.patch((tasks) => tasks.filter((task) => task.id !== vars.draftId));
      cache.reconcile();
      notice("task:create", "Item not added", error);
    },
  };
};

export function useTaskMutations(key: TaskSourceKey, service: string) {
  const backend = useSurfacesBackend();
  const queryClient = useQueryClient();
  const notice = failureNotice(service);
  const setValue = useMutation(
    taskValueMutation(
      queryClient,
      key,
      (vars) =>
        backend.updateTask(key.conversationId, key.fileId, vars.itemId, {
          fieldId: vars.fieldId,
          value: vars.value,
        }),
      notice
    )
  );
  const create = useMutation(
    taskCreateMutation(
      queryClient,
      key,
      (vars) =>
        backend.createTask(key.conversationId, key.fileId, {
          values: vars.values,
        }),
      notice
    )
  );
  return {
    setValue: (vars: ValueVars) => setValue.mutate(vars),
    create: (values: Values) =>
      create.mutate({
        draftId: ExternalId.make(`draft-${crypto.randomUUID()}`),
        values,
      }),
  };
}
