import { LABEL_DESCRIPTION_MAX, type SmartLabel } from "@avazal/schema/mail-ai";
import { Button } from "@avazal/ui/components/button";
import { cn } from "@avazal/ui/lib/utils";
import { useStore } from "@tanstack/react-form";
import type { KeyboardEvent } from "react";
import { DeleteLabelButton } from "@/components/labels/delete-label-button";
import { LabelColorMenu } from "@/components/labels/label-color-menu";
import { descriptionValidator, nameValidator } from "@/labels/label-form";
import type { LabelSaveError } from "@/labels/label-save-error";
import type { LabelForm } from "@/labels/use-label-form";

export const LABEL_FORM = "label-editor";

const TEXT =
  "w-full bg-transparent p-0 text-label leading-5 outline-none placeholder:text-ink-subtle";

export function LabelEditRow({
  form,
  label,
  onCancel,
  onDelete,
  saveError,
}: {
  readonly form: LabelForm;
  readonly label: SmartLabel | null;
  readonly onCancel: () => void;
  readonly onDelete: () => Promise<void>;
  readonly saveError: LabelSaveError | null;
}) {
  const fieldError = useStore(form.store, (state) => {
    const fields = [state.fieldMeta.name, state.fieldMeta.description];
    const shown = fields.find(
      (meta) => meta?.isTouched && meta.errors.length > 0
    );
    return shown?.errors[0]?.message ?? null;
  });
  const error = fieldError ?? saveError?.message ?? null;
  const cancelOnEscape = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onCancel();
    }
  };
  return (
    <li>
      <form
        className="flex gap-2.5 py-3.5 pr-2 pl-4"
        id={LABEL_FORM}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit();
        }}
      >
        <span className="flex h-5 w-3 shrink-0 items-center justify-center">
          <form.Field name="color">
            {(field) => (
              <LabelColorMenu
                onChange={field.handleChange}
                value={field.state.value}
              />
            )}
          </form.Field>
        </span>
        <div className="flex min-w-0 max-w-117.5 flex-1 flex-col gap-1.5">
          <form.Field name="name" validators={{ onChange: nameValidator }}>
            {(field) => (
              <input
                aria-invalid={field.state.meta.errors.length > 0}
                aria-label="Name"
                autoComplete="off"
                autoFocus
                className={cn(TEXT, "font-medium text-ink")}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                onKeyDown={cancelOnEscape}
                placeholder="Name"
                value={field.state.value}
              />
            )}
          </form.Field>
          <form.Field
            name="description"
            validators={{ onChange: descriptionValidator }}
          >
            {(field) => (
              <textarea
                aria-invalid={field.state.meta.errors.length > 0}
                aria-label="Description"
                className={cn(
                  TEXT,
                  "field-sizing-content resize-none text-ink-secondary"
                )}
                maxLength={LABEL_DESCRIPTION_MAX}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                onKeyDown={(event) => {
                  cancelOnEscape(event);
                  if (
                    event.key === "Enter" &&
                    (event.metaKey || event.ctrlKey)
                  ) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
                placeholder="Say what belongs and what doesn't. Avazal reads this to decide."
                rows={1}
                value={field.state.value}
              />
            )}
          </form.Field>
          {error ? (
            <p className="text-destructive text-xs leading-4" role="alert">
              {error}
            </p>
          ) : null}
        </div>
        <div className="ml-auto flex shrink-0 items-start">
          {label ? (
            <DeleteLabelButton label={label} onDelete={onDelete} />
          ) : (
            <Button
              className="px-2"
              onClick={onCancel}
              size="mail"
              type="button"
              variant="quiet"
            >
              Cancel
            </Button>
          )}
        </div>
      </form>
    </li>
  );
}
