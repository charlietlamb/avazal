import { Button } from "@avazal/ui/components/button";
import { Input } from "@avazal/ui/components/input";
import { SettingsRow } from "@/components/settings/settings-row";
import {
  requiredText,
  useInlineTextForm,
} from "@/settings/use-inline-text-form";

const SAVE_NOTES = {
  idle: null,
  saved: "Saved",
  failed: "Couldn't save. Try again.",
} as const;

export function InlineTextRow({
  description,
  disabled = false,
  id,
  label,
  maxLength,
  onSave,
  value,
}: {
  readonly description: string;
  readonly disabled?: boolean;
  readonly id: string;
  readonly label: string;
  readonly maxLength: number;
  readonly onSave: (value: string) => Promise<unknown>;
  readonly value: string;
}) {
  const { form, saveState } = useInlineTextForm({ onSave, value });
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit();
      }}
    >
      <SettingsRow
        control={
          <form.Subscribe
            selector={(state) => ({
              dirty: state.isDirty,
              submitting: state.isSubmitting,
              valid: state.canSubmit,
            })}
          >
            {({ dirty, submitting, valid }) => (
              <div className="flex shrink-0 items-center gap-2">
                <span
                  aria-live="polite"
                  className="text-ink-muted text-xs leading-4"
                >
                  {dirty ? null : SAVE_NOTES[saveState]}
                </span>
                <form.Field
                  name="value"
                  validators={{ onChange: requiredText }}
                >
                  {(field) => (
                    <Input
                      aria-invalid={field.state.meta.errors.length > 0}
                      className="w-56"
                      disabled={disabled}
                      id={id}
                      maxLength={maxLength}
                      onBlur={field.handleBlur}
                      onChange={(event) =>
                        field.handleChange(event.target.value)
                      }
                      value={field.state.value}
                    />
                  )}
                </form.Field>
                <Button
                  disabled={disabled || !dirty || !valid || submitting}
                  size="mail"
                  type="submit"
                  variant="line"
                >
                  {submitting ? "Saving…" : "Save"}
                </Button>
              </div>
            )}
          </form.Subscribe>
        }
        description={description}
        htmlFor={id}
        title={label}
      />
    </form>
  );
}
