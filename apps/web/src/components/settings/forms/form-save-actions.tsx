import { useStore } from "@tanstack/react-form";
import { LeaveGuard } from "@/components/settings/forms/leave-guard";
import { SaveButton } from "@/components/settings/forms/save-button";

interface SaveFlags {
  readonly canSubmit: boolean;
  readonly isDirty: boolean;
  readonly isSubmitting: boolean;
}

interface SavableForm {
  readonly store: Parameters<typeof useStore<SaveFlags, SaveFlags>>[0];
}

export function FormSaveActions({
  disabled = false,
  form,
  id,
}: {
  readonly disabled?: boolean;
  readonly form: SavableForm;
  readonly id: string;
}) {
  const dirty = useStore(form.store, (state) => state.isDirty);
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  const valid = useStore(form.store, (state) => state.canSubmit);
  return (
    <>
      <LeaveGuard unsaved={dirty} />
      <SaveButton
        disabled={disabled || !dirty || !valid}
        form={id}
        saving={submitting}
      />
    </>
  );
}
