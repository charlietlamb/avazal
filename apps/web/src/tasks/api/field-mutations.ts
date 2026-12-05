import type { TaskField } from "@avazal/schema/tasks/tasks";
import { toast } from "@avazal/ui/components/toast/show-toast";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { optimisticMutation } from "@/data/mutate";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { replaceById } from "@/lib/replace-by-id";
import { type FieldSave, fieldWrites } from "@/tasks/api/field-writes";
import { useSlackFieldSync } from "@/tasks/api/slack-field-sync";
import { taskSourceCache } from "@/tasks/api/tasks-mutations";
import type { TaskSourceKey } from "@/tasks/api/tasks-queries";
import { useQuietMutation } from "@/tasks/api/use-quiet-mutation";
import { revealField } from "@/tasks/fields/revealed-field";
import { fieldAfter, type NewField } from "@/tasks/fields/todo-fields";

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
  const writes = fieldWrites(backend, key);
  const sync = useSlackFieldSync(key, writes.sync);
  const remove = useQuietMutation({
    meta: INLINE_ERRORS,
    mutationFn: writes.remove,
    onSuccess: (_done, field) =>
      cache.patchFields((fields) =>
        fields.filter((entry) => entry.id !== field.id)
      ),
    onSettled: cache.reconcile,
  });
  const undo = (field: TaskField) =>
    remove.mutateAsync(field).catch(() =>
      toast.error({
        id: `todo:field:${field.id}`,
        title: `Couldn't remove ${field.name}`,
      })
    );
  const create = useQuietMutation({
    meta: INLINE_ERRORS,
    mutationFn: (field: NewField) => writes.create(field),
    onSuccess: (field: TaskField) => {
      revealField(field.id);
      cache.patchFields((fields) => [...fields, field]);
      toast.success({
        action: { label: "Undo", run: () => undo(field), shortcut: "undo" },
        id: `todo:field:${field.id}`,
        title: `Added ${field.name}`,
      });
    },
    onSettled: cache.reconcile,
  });
  const save = useQuietMutation(
    fieldSaveMutation(queryClient, key, writes.save, ({ field }) =>
      toast.error({
        id: `todo:field:${field.id}`,
        title: `Couldn't save ${field.name}`,
      })
    )
  );
  return {
    create: create.mutateAsync,
    remove: remove.mutateAsync,
    save: save.mutate,
    sync,
  };
}
