import type { AiSettings } from "@avazal/schema/mail-ai";
import { Button } from "@avazal/ui/components/button";
import { LeaveGuard } from "@/components/settings/leave-guard";
import { INSTRUCTIONS_MAX } from "@/drafts/draft-settings-state";
import { saveNote, useInstructionsForm } from "@/drafts/use-instructions-form";

export function InstructionsForm({
  settings,
  update,
}: {
  readonly settings: AiSettings;
  readonly update: (settings: AiSettings) => Promise<AiSettings>;
}) {
  const { form, result } = useInstructionsForm({ settings, update });
  return (
    <form
      className="flex flex-col gap-3 px-4 py-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit();
      }}
    >
      <form.AppField name="instructions">
        {(field) => (
          <field.TextareaField
            description="How you like to write: tone, sign-off, things to avoid."
            label="Instructions"
            maxLength={INSTRUCTIONS_MAX}
            placeholder="Short and warm. First names only. Never promise a date without checking with me first."
          />
        )}
      </form.AppField>
      <form.Subscribe
        selector={(state) => ({
          instructions: state.values.instructions,
          submitting: state.isSubmitting,
        })}
      >
        {({ instructions, submitting }) => (
          <div className="flex items-center justify-end gap-3">
            <LeaveGuard
              unsaved={instructions !== settings.instructions && !submitting}
            />
            <p
              aria-live="polite"
              className="text-[13px] text-ink-muted leading-4"
            >
              {saveNote(result, instructions)}
            </p>
            <Button
              disabled={instructions === settings.instructions || submitting}
              size="mail"
              type="submit"
              variant="line"
            >
              {submitting ? "Saving…" : "Save instructions"}
            </Button>
          </div>
        )}
      </form.Subscribe>
    </form>
  );
}
