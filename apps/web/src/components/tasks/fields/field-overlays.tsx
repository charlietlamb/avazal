import { FieldDeleteConfirmation } from "@/components/tasks/fields/field-delete-dialog";
import { FieldForm } from "@/components/tasks/fields/field-form";

export function FieldOverlays() {
  return (
    <>
      <FieldForm />
      <FieldDeleteConfirmation />
    </>
  );
}
