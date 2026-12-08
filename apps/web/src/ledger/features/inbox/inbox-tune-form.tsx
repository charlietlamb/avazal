import { NOTE_MAX } from "@avazal/ledger/schema/inbox-settings";
import { Textarea } from "@avazal/ui/components/inputs/textarea";
import { useQuery } from "@tanstack/react-query";
import {
  noteReading,
  STOP_OPTIONS,
} from "@/ledger/features/inbox/inbox-tuning";
import { useInboxTune } from "@/ledger/features/inbox/use-inbox-tune";
import { inboxCountsOptions } from "@/ledger/queries/inbox-queries";

export function InboxTuneForm() {
  const { form, save, settings } = useInboxTune();
  const counts = useQuery(inboxCountsOptions()).data;
  return (
    <form className="contents" onSubmit={(event) => event.preventDefault()}>
      <div className="flex flex-col gap-2.5 px-3.5 pt-3.5 pb-3">
        <span className="font-medium text-ink text-label/4">Sensitivity</span>
        <form.AppField listeners={{ onChange: save }} name="sensitivity">
          {(field) => (
            <field.SegmentedField
              aria-label="Sensitivity"
              options={STOP_OPTIONS}
              size="md"
            />
          )}
        </form.AppField>
        <p
          className="min-h-4 text-ink-faint text-xs/4"
          data-design="inbox-shown"
        >
          {counts === undefined ? null : (
            <>
              <span className="text-ink-body tabular-nums">
                {counts.needsYou}
              </span>{" "}
              in Inbox ·{" "}
              <span className="text-ink-body tabular-nums">
                {counts.hidden}
              </span>{" "}
              hidden
            </>
          )}
        </p>
      </div>
      <div className="h-px shrink-0 bg-border-subtle" />
      <form.Field
        listeners={{ onBlur: save, onChange: save, onChangeDebounceMs: 800 }}
        name="note"
      >
        {(field) => (
          <div className="flex flex-col gap-2 px-3.5 pt-3 pb-3.5">
            <label
              className="font-medium text-ink text-label/4"
              htmlFor={field.name}
            >
              Note
            </label>
            <Textarea
              className="min-h-16"
              id={field.name}
              maxLength={NOTE_MAX}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
              placeholder="Skip code. Flag important emails and Slack."
              value={field.state.value}
            />
            <span className="flex min-h-4 justify-between gap-3 text-xs/4">
              <span className="text-ink-faint" data-design="inbox-note-reading">
                {noteReading(settings)}
              </span>
              <span className="ms-auto shrink-0 text-ink-subtle tabular-nums">
                {field.state.value.length}/{NOTE_MAX}
              </span>
            </span>
          </div>
        )}
      </form.Field>
    </form>
  );
}
