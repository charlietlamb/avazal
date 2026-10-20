import type {
  LabelColor,
  SmartLabel,
  SmartLabelInput,
} from "@avazal/schema/mail-ai";
import { DialogTitle } from "@avazal/ui/components/ui/dialog";
import { useEffect } from "react";
import { DeleteLabelButton } from "@/components/labels/delete-label-button";
import { LabelColorPicker } from "@/components/labels/label-color-picker";
import { LabelEditorFooter } from "@/components/labels/label-editor-footer";
import { LabelPreviewPanel } from "@/components/labels/label-preview-panel";
import {
  DESCRIPTION_MAX,
  descriptionValidator,
  nameValidator,
} from "@/labels/label-form";
import type { LabelSaveError } from "@/labels/label-save-error";
import type {
  LabelSettingsActions,
  PreviewResult,
} from "@/labels/label-settings-state";
import { useLabelForm } from "@/labels/use-label-form";
import { useLabelPreview } from "@/labels/use-label-preview";

function ReportDirty({
  dirty,
  onChange,
}: {
  readonly dirty: boolean;
  readonly onChange: (dirty: boolean) => void;
}) {
  useEffect(() => {
    onChange(dirty);
  }, [dirty, onChange]);
  return null;
}

export function LabelEditor({
  actions,
  defaultColor,
  initialPreview,
  label,
  onCancel,
  onDirtyChange,
  onSave,
  saveError,
}: {
  readonly actions: LabelSettingsActions;
  readonly defaultColor: LabelColor;
  readonly initialPreview: PreviewResult | null;
  readonly label: SmartLabel | null;
  readonly onCancel: () => void;
  readonly onDirtyChange: (dirty: boolean) => void;
  readonly onSave: (input: SmartLabelInput) => Promise<void>;
  readonly saveError: LabelSaveError | null;
}) {
  const form = useLabelForm({ label, defaultColor, onSave });
  const preview = useLabelPreview(actions.preview, initialPreview);
  return (
    <form
      className="flex flex-col"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit();
      }}
    >
      <header className="flex h-12 items-center justify-between gap-3 border-border border-b pr-2 pl-5">
        <DialogTitle className="truncate font-medium text-[13px] text-ink leading-4">
          {label ? `Edit ${label.name}` : "New label"}
        </DialogTitle>
        {label ? (
          <DeleteLabelButton
            label={label}
            onDelete={() =>
              actions.remove(label.id).then(() => actions.edit(null))
            }
          />
        ) : null}
      </header>
      <div className="flex flex-col gap-5 p-5">
        <div className="grid gap-1.5">
          <form.AppField name="name" validators={{ onChange: nameValidator }}>
            {(field) => (
              <field.TextField label="Name" placeholder="Investors" />
            )}
          </form.AppField>
          {saveError?.onName ? (
            <p className="text-destructive text-xs" role="alert">
              {saveError.message}
            </p>
          ) : null}
        </div>
        <form.AppField
          name="description"
          validators={{ onChange: descriptionValidator }}
        >
          {(field) => (
            <field.TextareaField
              description="Say what belongs and what doesn't. Avazal reads this to decide."
              label="Description"
              maxLength={DESCRIPTION_MAX}
              placeholder="Partners and angels writing about our round or a meeting. Not fund newsletters or event invites."
            />
          )}
        </form.AppField>
        <form.Field name="color">
          {(field) => (
            <LabelColorPicker
              onChange={field.handleChange}
              value={field.state.value}
            />
          )}
        </form.Field>
      </div>
      <form.Subscribe selector={(state) => state.values}>
        {(values) => <LabelPreviewPanel preview={preview} values={values} />}
      </form.Subscribe>
      <form.Subscribe selector={(state) => state.isDirty}>
        {(dirty) => <ReportDirty dirty={dirty} onChange={onDirtyChange} />}
      </form.Subscribe>
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(submitting) => (
          <LabelEditorFooter
            creating={label === null}
            error={saveError?.onName ? null : (saveError?.message ?? null)}
            onCancel={onCancel}
            submitting={submitting}
          />
        )}
      </form.Subscribe>
    </form>
  );
}
