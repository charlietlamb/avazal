import { Input } from "@avazal/ui/components/input";
import { List } from "@avazal/ui/components/list";
import type { ReactNode } from "react";
import { LeaveGuard } from "@/components/settings/leave-guard";
import { SaveButton } from "@/components/settings/save-button";
import { SettingsLane } from "@/components/settings/settings-lane";
import {
  type InlineSaveState,
  type InlineTextForm,
  inlineNote,
  requiredText,
} from "@/settings/use-inline-text-form";

export function InlineTextFormElement({
  children,
  form,
  id,
}: {
  readonly children: ReactNode;
  readonly form: InlineTextForm;
  readonly id: string;
}) {
  return (
    <form
      id={id}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (form.state.isDirty) {
          form.handleSubmit();
        }
      }}
    >
      {children}
    </form>
  );
}

export function InlineTextSave({
  disabled = false,
  form,
  id,
}: {
  readonly disabled?: boolean;
  readonly form: InlineTextForm;
  readonly id: string;
}) {
  return (
    <form.Subscribe
      selector={(state) => ({
        dirty: state.isDirty,
        submitting: state.isSubmitting,
        valid: state.canSubmit,
      })}
    >
      {({ dirty, submitting, valid }) => (
        <>
          <LeaveGuard unsaved={dirty} />
          <SaveButton
            disabled={disabled || !dirty || !valid}
            form={id}
            saving={submitting}
          />
        </>
      )}
    </form.Subscribe>
  );
}

export function InlineTextRow({
  description,
  disabled = false,
  form,
  id,
  label,
  maxLength,
  saveState,
}: {
  readonly description: string;
  readonly disabled?: boolean;
  readonly form: InlineTextForm;
  readonly id: string;
  readonly label: string;
  readonly maxLength: number;
  readonly saveState: InlineSaveState;
}) {
  return (
    <form.Field name="value" validators={{ onChange: requiredText }}>
      {(field) => {
        const invalid = field.state.meta.isTouched
          ? field.state.meta.errors[0]?.message
          : undefined;
        const note = inlineNote({
          dirty: field.state.meta.isDirty,
          invalid,
          saveState,
        });
        return (
          <List.Row>
            <List.Content>
              <List.Title>
                <label htmlFor={id}>{label}</label>
              </List.Title>
              <List.Description>
                {description}
                <span
                  aria-live="polite"
                  className="block text-destructive empty:hidden"
                  id={`${id}-note`}
                >
                  {note.problem ? note.text : null}
                </span>
              </List.Description>
            </List.Content>
            <SettingsLane kind="control">
              <Input
                aria-describedby={`${id}-note`}
                aria-invalid={invalid !== undefined}
                className="h-7.5 w-60 rounded-control px-2.5 text-label"
                disabled={disabled}
                id={id}
                maxLength={maxLength}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                value={field.state.value}
              />
            </SettingsLane>
          </List.Row>
        );
      }}
    </form.Field>
  );
}
