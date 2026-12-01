import type { ShowIn } from "@avazal/schema/tasks/todo-fields";
import { useForm, useStore } from "@tanstack/react-form";
import { useTasks } from "@/components/tasks/tasks-context";
import {
  choiceOf,
  editOf,
  type FieldFormTarget,
  hasChange,
  newTodoField,
  retypeBlocked,
  showInOf,
  showTabs,
} from "@/tasks/fields/todo-fields";

export function useFieldForm(target: FieldFormTarget) {
  const { addField, saveField, setFieldEdit, source, tabs } = useTasks(
    "addField",
    "saveField",
    "setFieldEdit",
    "source",
    "tabs"
  );
  const views = showTabs(tabs);
  const field = target._tag === "Edit" ? target.field : null;
  const close = () => setFieldEdit(null);
  const showIn: ShowIn =
    field === null ? "all" : showInOf(field.visibility, views);
  const form = useForm({
    defaultValues: {
      name: field?.name ?? "",
      choice:
        target._tag === "Create" ? target.choice : choiceOf(target.field.type),
      showIn,
    },
    onSubmit: async ({ value }) => {
      if (field === null) {
        await addField(newTodoField(value.name, value.choice, value.showIn));
      } else {
        const change = editOf(field, value, views);
        if (hasChange(change)) {
          saveField({ field, ...change });
        }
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
  return {
    close,
    editing: field !== null,
    form,
    retype: field === null ? null : retypeBlocked(source, field),
    status,
  };
}
