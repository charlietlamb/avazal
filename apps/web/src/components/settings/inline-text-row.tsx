import { Button } from "@avazal/ui/components/button";
import { Input } from "@avazal/ui/components/input";
import { cn } from "@avazal/ui/lib/utils";
import { LeaveGuard } from "@/components/settings/leave-guard";
import { SettingsRow } from "@/components/settings/settings-row";
import {
  inlineNote,
  requiredText,
  useInlineTextForm,
} from "@/settings/use-inline-text-form";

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
                <LeaveGuard unsaved={dirty} />
                <form.Field
                  name="value"
                  validators={{ onChange: requiredText }}
                >
                  {(field) => {
                    const invalid = field.state.meta.isTouched
                      ? field.state.meta.errors[0]?.message
                      : undefined;
                    const note = inlineNote({ dirty, invalid, saveState });
                    return (
                      <>
                        <span
                          aria-live="polite"
                          className={cn(
                            "text-xs leading-4",
                            note.problem ? "text-destructive" : "text-ink-muted"
                          )}
                          id={`${id}-note`}
                        >
                          {note.text}
                        </span>
                        <Input
                          aria-describedby={`${id}-note`}
                          aria-invalid={invalid !== undefined}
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
                      </>
                    );
                  }}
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
