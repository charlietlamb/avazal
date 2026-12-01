import type { TaskField } from "@avazal/schema/tasks/tasks";
import type { NewTodoField } from "@avazal/schema/tasks/todo-fields";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { showTodoToast } from "@/components/tasks/todo-toast";
import { optimisticMutation } from "@/data/mutate";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { replaceById } from "@/lib/replace-by-id";
import { taskSourceCache } from "@/tasks/api/tasks-mutations";
import type { TaskSourceKey } from "@/tasks/api/tasks-queries";
import { useQuietMutation } from "@/tasks/api/use-quiet-mutation";
import { type FieldChange, fieldAfter } from "@/tasks/fields/todo-fields";

export interface FieldSave extends FieldChange {
  readonly field: TaskField;
}

export const fieldSaveMutation = (
  queryClient: QueryClient,
  key: TaskSourceKey,
  run: (save: FieldSave) => Promise<TaskField>,
  failed: (save: FieldSave) => void
) => {
  const cache = taskSourceCache(queryClient, key);
  return optimisticMutation<FieldSave, TaskField>(queryClient, {
    failed,
    latestWins: ["todo-field", key.fileId],
    meta: INLINE_ERRORS,
    patch: (change) =>
      cache.patchFields((fields) =>
        replaceById(fields, change.field.id, (field) =>
          fieldAfter(field, change)
        )
      ),
    run,
    scope: () => [cache.queryKey],
  });
};

export function useFieldMutations(key: TaskSourceKey) {
  const backend = useSurfacesBackend();
  const queryClient = useQueryClient();
  const cache = taskSourceCache(queryClient, key);
  const { conversationId, fileId } = key;
  const remove = useQuietMutation({
    meta: INLINE_ERRORS,
    mutationFn: (field: TaskField) =>
      backend.deleteField(conversationId, fileId, field.id),
    onSuccess: (_done, field) =>
      cache.patchFields((fields) =>
        fields.filter((entry) => entry.id !== field.id)
      ),
    onSettled: cache.reconcile,
  });
  const undo = (field: TaskField) =>
    remove.mutateAsync(field).catch(() =>
      showTodoToast({
        id: `todo:field:${field.id}`,
        title: `Couldn't remove ${field.name}`,
      })
    );
  const create = useQuietMutation({
    meta: INLINE_ERRORS,
    mutationFn: (field: NewTodoField) =>
      backend.createField(conversationId, fileId, field),
    onSuccess: (field: TaskField) => {
      cache.patchFields((fields) => [...fields, field]);
      showTodoToast({
        id: `todo:field:${field.id}`,
        onUndo: () => undo(field),
        title: `Added ${field.name}`,
      });
    },
    onSettled: cache.reconcile,
  });
  const save = useQuietMutation(
    fieldSaveMutation(
      queryClient,
      key,
      async ({ field, patch, views }) => {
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
      ({ field }) =>
        showTodoToast({
          id: `todo:field:${field.id}`,
          title: `Couldn't save ${field.name}`,
        })
    )
  );
  return {
    create: create.mutateAsync,
    remove: remove.mutateAsync,
    save: save.mutate,
  };
}
