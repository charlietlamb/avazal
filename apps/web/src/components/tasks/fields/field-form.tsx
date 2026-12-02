import { Popover } from "@avazal/ui/components/overlays/popover";
import { useState } from "react";
import { FieldFormBody } from "@/components/tasks/fields/field-form-body";
import { useTasks } from "@/components/tasks/tasks-context";
import type { FieldFormTarget } from "@/tasks/fields/todo-fields";

export function FieldForm() {
  const { fieldEdit, setFieldEdit } = useTasks("fieldEdit", "setFieldEdit");
  const target =
    fieldEdit?._tag === "Create" || fieldEdit?._tag === "Edit"
      ? fieldEdit
      : null;
  const [shown, setShown] = useState<{
    readonly key: number;
    readonly target: FieldFormTarget;
  } | null>(null);
  if (target !== null && target !== shown?.target) {
    setShown({ key: (shown?.key ?? 0) + 1, target });
  }
  return (
    <Popover
      onOpenChange={(open) => {
        if (!open) {
          setFieldEdit(null);
        }
      }}
      open={target !== null}
    >
      {shown === null ? null : (
        <FieldFormBody key={shown.key} target={shown.target} />
      )}
    </Popover>
  );
}
