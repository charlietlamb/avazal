import { ExternalId } from "@avazal/schema/chat-ids";
import type {
  FieldValue,
  Task,
  TaskSource,
  TaskView,
} from "@avazal/schema/tasks";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { failureNotice, snapshotOf } from "@/chat/surfaces-mutations";
import { INLINE_ERRORS } from "@/errors/error-policy";
import {
  type TaskSourceKey,
  tasksKey,
  taskViewKey,
} from "@/tasks/tasks-queries";

interface ValueVars {
  readonly fieldId: string;
  readonly itemId: ExternalId;
  readonly value: FieldValue;
}

type Values = Task["values"];

const mapTasks = (
  source: TaskSource,
  update: (tasks: readonly Task[]) => readonly Task[]
): TaskSource => ({ ...source, tasks: update(source.tasks) });

const replaceTask = (id: ExternalId, next: Task) => (tasks: readonly Task[]) =>
  tasks.map((task) => (task.id === id ? next : task));

const draftTask = (id: ExternalId, values: Values): Task => ({
  id,
  values,
  createdAt: null,
  createdBy: null,
  updatedAt: null,
  comments: null,
});

export function useTaskMutations(key: TaskSourceKey, service: string) {
  const backend = useSurfacesBackend();
  const queryClient = useQueryClient();
  const notice = failureNotice(service);
  const queryKey = tasksKey(key);
  const patch = (update: (source: TaskSource) => TaskSource) =>
    queryClient.setQueryData<TaskSource>(
      queryKey,
      (source) => source && update(source)
    );

  const setValue = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: (vars: ValueVars) =>
      backend.updateTask(key.conversationId, key.fileId, vars.itemId, {
        fieldId: vars.fieldId,
        value: vars.value,
      }),
    onMutate: async (vars) => {
      const snapshot = await snapshotOf<TaskSource>(queryClient, queryKey);
      patch((source) =>
        mapTasks(source, (tasks) =>
          tasks.map((task) =>
            task.id === vars.itemId
              ? {
                  ...task,
                  values: { ...task.values, [vars.fieldId]: vars.value },
                }
              : task
          )
        )
      );
      return snapshot;
    },
    onSuccess: (saved) =>
      patch((source) => mapTasks(source, replaceTask(saved.id, saved))),
    onError: (error, vars, snapshot) => {
      queryClient.setQueryData(queryKey, snapshot);
      notice(`task:${vars.itemId}:${vars.fieldId}`, "Not saved", error);
    },
  });

  const create = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: (vars: {
      readonly draftId: ExternalId;
      readonly values: Values;
    }) =>
      backend.createTask(key.conversationId, key.fileId, {
        values: vars.values,
      }),
    onMutate: async (vars) => {
      const snapshot = await snapshotOf<TaskSource>(queryClient, queryKey);
      patch((source) =>
        mapTasks(source, (tasks) => [
          ...tasks,
          draftTask(vars.draftId, vars.values),
        ])
      );
      return snapshot;
    },
    onSuccess: (saved, vars) =>
      patch((source) => mapTasks(source, replaceTask(vars.draftId, saved))),
    onError: (error, _vars, snapshot) => {
      queryClient.setQueryData(queryKey, snapshot);
      notice("task:create", "Item not added", error);
    },
  });

  return {
    setValue: (vars: ValueVars) => setValue.mutate(vars),
    create: (values: Values) =>
      create.mutate({
        draftId: ExternalId.make(`draft-${crypto.randomUUID()}`),
        values,
      }),
  };
}

export function useSaveTaskView(key: TaskSourceKey) {
  const backend = useSurfacesBackend();
  const queryClient = useQueryClient();
  const queryKey = taskViewKey(key);
  const mutation = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: (view: TaskView) =>
      backend.saveTaskView(key.conversationId, key.fileId, view),
    onMutate: (view) => {
      queryClient.setQueryData(queryKey, view);
    },
  });
  return (view: TaskView) => mutation.mutate(view);
}
