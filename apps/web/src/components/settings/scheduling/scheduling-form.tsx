import type { SchedulingPreferences } from "@avazal/schema/scheduling";
import { Button } from "@avazal/ui/components/button";
import { Switch } from "@avazal/ui/components/switch";
import { cn } from "@avazal/ui/lib/utils";
import { LeaveGuard } from "@/components/settings/leave-guard";
import { CalendarRow } from "@/components/settings/scheduling/calendar-row";
import { OptionRow } from "@/components/settings/scheduling/option-row";
import { WeeklyRangesGroup } from "@/components/settings/scheduling/weekly-ranges-group";
import { SettingsGroup } from "@/components/settings/settings-group";
import { SettingsList } from "@/components/settings/settings-list";
import { SettingsRow } from "@/components/settings/settings-row";
import {
  BUFFER_OPTIONS,
  durationLabel,
  MEETING_OPTIONS,
  NOTICE_OPTIONS,
  timeZoneLabel,
  timeZoneOptions,
  withValue,
} from "@/settings/scheduling-form";
import { inlineNote } from "@/settings/use-inline-text-form";
import { useSchedulingForm } from "@/settings/use-scheduling-form";

const HOLDS_SWITCH = "scheduling-holds-busy";

export function SchedulingForm({
  disabled = false,
  preferences,
}: {
  readonly disabled?: boolean;
  readonly preferences: SchedulingPreferences;
}) {
  const { form, saveState } = useSchedulingForm(preferences);
  return (
    <form
      className="flex flex-col gap-10"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit();
      }}
    >
      <SettingsGroup title="Time zone">
        <SettingsList>
          <form.Field name="timeZone">
            {(field) => (
              <OptionRow
                description="Working hours, focus time and the dates in your drafts use this zone."
                label={timeZoneLabel}
                onChange={field.handleChange}
                options={timeZoneOptions(field.state.value)}
                title="Time zone"
                value={field.state.value}
              />
            )}
          </form.Field>
          <CalendarRow />
        </SettingsList>
      </SettingsGroup>
      <form.Field name="workingHours">
        {(field) => (
          <WeeklyRangesGroup
            description="Avazal only suggests meeting times inside these hours. Split a day for a long lunch."
            empty="Not working"
            id="working-hours"
            noun="hours"
            onChange={field.handleChange}
            ranges={field.state.value}
            title="Working hours"
          />
        )}
      </form.Field>
      <form.Field name="focusBlocks">
        {(field) => (
          <WeeklyRangesGroup
            description="Time Avazal keeps free of meetings, even inside working hours."
            empty="No focus time"
            id="focus-blocks"
            noun="focus time"
            onChange={field.handleChange}
            ranges={field.state.value}
            title="Focus time"
          />
        )}
      </form.Field>
      <SettingsGroup title="Meetings">
        <SettingsList>
          <form.Field name="meetingMinutes">
            {(field) => (
              <OptionRow
                description="How long a suggested meeting lasts."
                label={durationLabel}
                onChange={field.handleChange}
                options={withValue(MEETING_OPTIONS, field.state.value)}
                title="Meeting length"
                value={field.state.value}
              />
            )}
          </form.Field>
          <form.Field name="bufferMinutes">
            {(field) => (
              <OptionRow
                description="Free time kept before and after each meeting."
                label={durationLabel}
                onChange={field.handleChange}
                options={withValue(BUFFER_OPTIONS, field.state.value)}
                title="Buffer"
                value={field.state.value}
              />
            )}
          </form.Field>
          <form.Field name="minimumNoticeMinutes">
            {(field) => (
              <OptionRow
                description="The soonest Avazal suggests a meeting from now."
                label={durationLabel}
                onChange={field.handleChange}
                options={withValue(NOTICE_OPTIONS, field.state.value)}
                title="Minimum notice"
                value={field.state.value}
              />
            )}
          </form.Field>
        </SettingsList>
      </SettingsGroup>
      <SettingsGroup title="Calendar holds">
        <SettingsList>
          <form.Field name="holds">
            {(field) => (
              <SettingsRow
                control={
                  <Switch
                    checked={field.state.value === "busy"}
                    id={HOLDS_SWITCH}
                    onCheckedChange={(busy) =>
                      field.handleChange(busy ? "busy" : "free")
                    }
                  />
                }
                description={
                  field.state.value === "busy"
                    ? "Holds block your calendar until the time is confirmed."
                    : "Holds sit on your calendar as free, so others can still book you."
                }
                htmlFor={HOLDS_SWITCH}
                title="Show holds as busy"
              />
            )}
          </form.Field>
        </SettingsList>
      </SettingsGroup>
      <form.Subscribe
        selector={(state) => ({
          dirty: state.isDirty,
          submitting: state.isSubmitting,
          valid: state.canSubmit,
        })}
      >
        {({ dirty, submitting, valid }) => {
          const note = inlineNote({
            dirty,
            invalid: valid ? undefined : "Fix the times above before saving.",
            saveState,
          });
          return (
            <div className="flex min-h-7 items-center justify-end gap-3">
              <LeaveGuard unsaved={dirty} />
              <span
                aria-live="polite"
                className={cn(
                  "text-xs leading-4",
                  note.problem ? "text-destructive" : "text-ink-muted"
                )}
              >
                {note.text}
              </span>
              <Button
                disabled={disabled || !dirty || !valid || submitting}
                size="mail"
                type="submit"
                variant="line"
              >
                Save
              </Button>
            </div>
          );
        }}
      </form.Subscribe>
    </form>
  );
}
