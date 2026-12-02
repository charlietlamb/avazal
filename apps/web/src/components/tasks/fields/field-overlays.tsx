import { FieldDeleteConfirmation } from "@/components/tasks/fields/field-delete-dialog";
import { FieldForm } from "@/components/tasks/fields/field-form";
import { FieldSyncConfirmation } from "@/components/tasks/fields/field-sync-dialog";

export function FieldOverlays() {
  return (
    <>
      <FieldForm />
      <FieldDeleteConfirmation />
      <FieldSyncConfirmation />
    </>
  );
}
