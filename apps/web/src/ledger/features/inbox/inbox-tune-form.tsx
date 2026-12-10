import { NOTE_MAX } from "@avazal/ledger/schema/inbox-settings";
import { Switch } from "@avazal/ui/components/inputs/switch";
import { Textarea } from "@avazal/ui/components/inputs/textarea";
import { cn } from "@avazal/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  BUTTON_BASE,
  BUTTON_VARIANT,
} from "@/ledger/components/controls/button-styles";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { noteReading } from "@/ledger/features/inbox/inbox-tuning";
import { useInboxTune } from "@/ledger/features/inbox/use-inbox-tune";
import { inboxCountsOptions } from "@/ledger/queries/inbox-queries";

const META = "text-ink-faint text-xs/4 tabular-nums";

export function InboxTuneForm() {
  const { form, save, toggleDms, settings, saving } = useInboxTune();
  const counts = useQuery(inboxCountsOptions()).data;
  const reading = saving ? null : noteReading(settings);
  return (
    <form
      className="flex flex-col gap-0.5 p-1.5"
      onSubmit={(event) => event.preventDefault()}
    >
      <form.Field
        listeners={{ onBlur: save, onChange: save, onChangeDebounceMs: 800 }}
        name="note"
      >
        {(field) => (
          <div className="flex flex-col gap-1">
            <Textarea
              aria-label="Note"
              className="peer max-h-33 min-h-14 rounded-sm border-transparent bg-alpha-4 px-2.5 py-1.75 text-label shadow-none placeholder:text-ink-faint"
              maxLength={NOTE_MAX}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
              placeholder="Skip code. Flag important emails and Slack."
              value={field.state.value}
            />
            <span
              className={cn(
                META,
                "hidden px-2.5 text-right peer-focus:block",
                field.state.value.length >= NOTE_MAX - 20 &&
                  "font-medium text-ink"
              )}
            >
              {field.state.value.length}/{NOTE_MAX}
            </span>
            {reading === null ? null : (
              <p
                className={cn(META, "px-2.5 peer-focus:hidden")}
                data-design="inbox-note-reading"
              >
                {reading}
              </p>
            )}
          </div>
        )}
      </form.Field>
      <div className="flex h-9 items-center gap-2.5 pr-2 pl-2.5">
        <SourceIcon kind="slack" size={14} />
        <label
          className="flex-1 text-ink text-label/4.5"
          htmlFor={settings.slackConnected ? "slackDms" : undefined}
        >
          DM me in Slack
        </label>
        {settings.slackConnected ? (
          <form.Field
            listeners={{ onChange: ({ value }) => toggleDms(value) }}
            name="slackDms"
          >
            {(field) => (
              <Switch
                checked={field.state.value}
                id={field.name}
                onCheckedChange={field.handleChange}
                size="sm"
                thumbClassName="data-checked:bg-menu"
              />
            )}
          </form.Field>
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
      <div
        className={cn(
          META,
          "-mx-1.5 -mb-1.5 flex h-7 items-center border-border-subtle border-t bg-fill-card pl-4"
        )}
      >
        <span data-design="inbox-shown">
          {counts === undefined ? null : (
            <>
              <span className="text-ink-body">{counts.needsYou}</span> in Inbox
              · <span className="text-ink-body">{counts.hidden}</span> hidden
            </>
          )}
        </span>
      </div>
    </form>
  );
}
