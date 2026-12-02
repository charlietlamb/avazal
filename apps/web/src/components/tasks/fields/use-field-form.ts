import type { ShowIn } from "@avazal/schema/tasks/todo-fields";
import { useForm, useStore } from "@tanstack/react-form";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { useTasks } from "@/components/tasks/tasks-context";
import {
  choiceOf,
  editOf,
  type FieldFormTarget,
  fieldAfter,
  hasChange,
  isSlackField,
  newTodoField,
  retypeBlocked,
  showInOf,
  showTabs,
  slackViewOf,
  syncRowOf,
} from "@/tasks/fields/todo-fields";

export function useFieldForm(target: FieldFormTarget) {
  const { addField, saveField, setFieldEdit, source, tab, tabs } = useTasks(
    "addField",
    "saveField",
    "setFieldEdit",
    "source",
    "tab",
    "tabs"
  );
  const canAskSlack = useSurfacesBackend().canAskSlack();
  const views = showTabs(tabs);
  const field = target._tag === "Edit" ? target.field : null;
  const close = () => setFieldEdit(null);
  const showIn: ShowIn =
    field?.visibility === undefined ? "all" : showInOf(field.visibility, views);
  const form = useForm({
    defaultValues: {
      name: field?.name ?? "",
      choice:
        target._tag === "Create" ? target.choice : choiceOf(target.field.type),
      showIn,
      sync: field !== null && isSlackField(field),
    },
    onSubmit: async ({ value }) => {
      const syncs =
        value.sync &&
        syncRowOf(field, value.choice.kind, canAskSlack).reason === null;
      if (field === null) {
        await addField({
          field: newTodoField(value.name, value.choice, value.showIn),
          slackView: syncs ? slackViewOf(source, tab) : null,
        });
        close();
        return;
      }
      const change = editOf(field, value, views);
      if (hasChange(change)) {
        saveField({ field, ...change });
      }
      if (syncs) {
        setFieldEdit({ _tag: "Sync", field: fieldAfter(field, change) });
        return;
      }
      close();
    },
  });
  const status = useStore(form.store, (state) => {
    if (state.isSubmitting) {
      return "pending";
    }
    return state.submissionAttempts > 0 && !state.isSubmitSuccessful
      ? "failed"
      : "idle";
  });
  const kind = useStore(form.store, (state) => state.values.choice.kind);
  return {
    close,
    editing: field !== null,
    form,
    retype: field === null ? null : retypeBlocked(source, field, canAskSlack),
    showsViews: field === null || field.visibility !== undefined,
    status,
    sync: syncRowOf(field, kind, canAskSlack),
  };
}
