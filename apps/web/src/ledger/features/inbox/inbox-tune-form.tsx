import { NOTE_MAX } from "@avazal/ledger/schema/inbox-settings";
import { Textarea } from "@avazal/ui/components/inputs/textarea";
import { cn } from "@avazal/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  BUTTON_BASE,
  BUTTON_VARIANT,
} from "@/ledger/components/controls/button-styles";
import {
  noteReading,
  STOP_OPTIONS,
} from "@/ledger/features/inbox/inbox-tuning";
import { useInboxTune } from "@/ledger/features/inbox/use-inbox-tune";
import { inboxCountsOptions } from "@/ledger/queries/inbox-queries";

const SECTION = "flex flex-col gap-2.5 px-3.5 py-3";
const HEADER = "flex min-h-5 items-center justify-between gap-3";
const LABEL = "font-medium text-ink text-label/5";
const META = "text-ink-faint text-xs/4 tabular-nums";

export function InboxTuneForm() {
  const { form, save, toggleDms, settings } = useInboxTune();
  const counts = useQuery(inboxCountsOptions()).data;
  const reading = noteReading(settings);
  return (
    <form
      className="divide-y divide-border-subtle"
      onSubmit={(event) => event.preventDefault()}
    >
      <div className={SECTION}>
        <div className={HEADER}>
          <span className={LABEL}>Sensitivity</span>
          <span className={META} data-design="inbox-shown">
            {counts === undefined ? null : (
              <>
                <span className="text-ink-body">{counts.needsYou}</span> in
                Inbox · <span className="text-ink-body">{counts.hidden}</span>{" "}
                hidden
              </>
            )}
          </span>
        </div>
        <form.AppField listeners={{ onChange: save }} name="sensitivity">
          {(field) => (
            <field.SegmentedField
              aria-label="Sensitivity"
              options={STOP_OPTIONS}
              size="md"
            />
          )}
        </form.AppField>
      </div>
      <form.Field
        listeners={{ onBlur: save, onChange: save, onChangeDebounceMs: 800 }}
        name="note"
      >
        {(field) => (
          <div className={SECTION}>
            <div className={HEADER}>
              <label className={LABEL} htmlFor={field.name}>
                Note
              </label>
              <span
                className={
                  field.state.value.length >= NOTE_MAX - 20
                    ? "text-ink text-xs/4 tabular-nums"
                    : META
                }
              >
                {field.state.value.length}/{NOTE_MAX}
              </span>
            </div>
            <Textarea
              className="max-h-32 min-h-16 border-transparent bg-alpha-4 px-2.5 py-1.5 text-label shadow-none placeholder:text-ink-faint"
              id={field.name}
              maxLength={NOTE_MAX}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
              placeholder="Skip code. Flag important emails and Slack."
              value={field.state.value}
            />
            {reading === null ? null : (
              <p className={META} data-design="inbox-note-reading">
                {reading}
              </p>
            )}
          </div>
        )}
      </form.Field>
      <div className={cn(HEADER, "px-3.5 py-3")}>
        <label className={LABEL} htmlFor="slackDms">
          DM me in Slack
        </label>
        {settings.slackConnected ? (
          <form.AppField
            listeners={{ onChange: ({ value }) => toggleDms(value) }}
            name="slackDms"
          >
            {(field) => <field.SwitchField />}
          </form.AppField>
        ) : (
          <Link
            className={cn(BUTTON_BASE, BUTTON_VARIANT.outline)}
            search={{ view: "grid" }}
            to="/sources"
          >
            Connect Slack
          </Link>
        )}
      </div>
    </form>
  );
}
