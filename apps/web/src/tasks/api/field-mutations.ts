import type { TaskField, TaskSource } from "@avazal/schema/tasks/tasks";
import type { NewTodoField } from "@avazal/schema/tasks/todo-fields";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { showTodoToast } from "@/components/tasks/todo-toast";
import { optimisticMutation } from "@/data/mutate";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { replaceById } from "@/lib/replace-by-id";
import { type TaskSourceKey, tasksKey } from "@/tasks/api/tasks-queries";
import { useQuietMutation } from "@/tasks/api/use-quiet-mutation";
import { type FieldChange, fieldAfter } from "@/tasks/fields/todo-fields";

export interface FieldSave extends FieldChange {
  readonly field: TaskField;
}

type FieldsUpdate = (fields: readonly TaskField[]) => readonly TaskField[];

const fieldsCache = (queryClient: QueryClient, key: TaskSourceKey) => {
  const queryKey = tasksKey(key);
  return {
    queryKey,
    patch: (update: FieldsUpdate) =>
      queryClient.setQueryData<TaskSource>(
        queryKey,
        (source) => source && { ...source, fields: update(source.fields) }
      ),
    reconcile: () => queryClient.invalidateQueries({ queryKey, exact: true }),
  };
};

export function useFieldMutations(key: TaskSourceKey) {
  const backend = useSurfacesBackend();
  const queryClient = useQueryClient();
  const cache = fieldsCache(queryClient, key);
  const { conversationId, fileId } = key;
  const remove = useQuietMutation({
    meta: INLINE_ERRORS,
    mutationFn: (field: TaskField) =>
      backend.deleteField(conversationId, fileId, field.id),
    onSuccess: (_done, field) =>
      cache.patch((fields) => fields.filter((entry) => entry.id !== field.id)),
    onSettled: cache.reconcile,
  });
  const create = useQuietMutation({
    meta: INLINE_ERRORS,
    mutationFn: (field: NewTodoField) =>
      backend.createField(conversationId, fileId, field),
    onSuccess: (field: TaskField) => {
      cache.patch((fields) => [...fields, field]);
      showTodoToast({
        id: `todo:field:${field.id}`,
        onUndo: () => remove.mutate(field),
        title: `Added ${field.name}`,
      });
    },
    onSettled: cache.reconcile,
  });
  const save = useQuietMutation(
    optimisticMutation<FieldSave, TaskField>(queryClient, {
      meta: INLINE_ERRORS,
      run: async ({ field, patch, views }) => {
        const updated =
          Object.keys(patch).length === 0
            ? field
            : await backend.updateField(
                conversationId,
                fileId,
                field.id,
                patch
              );
        return views.length === 0
          ? updated
          : backend.setFieldViews(conversationId, fileId, field.id, views);
      },
      scope: () => [cache.queryKey],
      patch: (change) =>
        cache.patch((fields) =>
          replaceById(fields, change.field.id, (field) =>
            fieldAfter(field, change)
          )
        ),
      failed: ({ field }) =>
        showTodoToast({
          id: `todo:field:${field.id}`,
          title: `Couldn't save ${field.name}`,
        }),
    })
  );
  return {
    create: create.mutateAsync,
    remove: remove.mutateAsync,
    save: save.mutate,
  };
}
