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

const SECTION = "flex flex-col gap-2 py-3.5";
const LABEL = "font-medium text-ink text-label/4";

export function InboxTuneForm() {
  const { form, save, toggleDms, settings } = useInboxTune();
  const counts = useQuery(inboxCountsOptions()).data;
  return (
    <form
      className="divide-y divide-border-subtle"
      onSubmit={(event) => event.preventDefault()}
    >
      <div className={SECTION}>
        <span className={LABEL}>Sensitivity</span>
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
      <form.Field
        listeners={{ onBlur: save, onChange: save, onChangeDebounceMs: 800 }}
        name="note"
      >
        {(field) => (
          <div className={SECTION}>
            <label className={LABEL} htmlFor={field.name}>
              Note
            </label>
            <div className="flex flex-col gap-1">
              <Textarea
                className="min-h-16 border-subtle bg-alpha-4 px-2.5 text-label shadow-none placeholder:text-ink-faint"
                id={field.name}
                maxLength={NOTE_MAX}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                placeholder="Skip code. Flag important emails and Slack."
                value={field.state.value}
              />
              <div className="flex min-h-4 justify-between gap-2 text-xs/4">
                <span
                  className="text-ink-faint"
                  data-design="inbox-note-reading"
                >
                  {noteReading(settings)}
                </span>
                <span
                  className={cn(
                    "shrink-0 tabular-nums",
                    field.state.value.length >= NOTE_MAX - 20
                      ? "text-ink"
                      : "text-ink-faint"
                  )}
                >
                  {field.state.value.length}/{NOTE_MAX}
                </span>
              </div>
            </div>
          </div>
        )}
      </form.Field>
      <div className="flex items-center justify-between gap-3 py-3.5">
        <label className={LABEL} htmlFor="slackDms">
          DM me in Slack
        </label>
        {settings.slackConnected || settings.slackDms ? (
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
