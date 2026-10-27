import type { SchedulingPreferences } from "@avazal/schema/scheduling";
import { List } from "@avazal/ui/components/list";
import { Switch } from "@avazal/ui/components/switch";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { LeaveGuard } from "@/components/settings/leave-guard";
import { SaveButton } from "@/components/settings/save-button";
import { CalendarRow } from "@/components/settings/scheduling/calendar-row";
import { CardHeading } from "@/components/settings/scheduling/card-heading";
import { FocusTime } from "@/components/settings/scheduling/focus-time";
import { HintRow } from "@/components/settings/scheduling/hint-row";
import { OptionSelect } from "@/components/settings/scheduling/option-select";
import { WeekRows } from "@/components/settings/scheduling/week-rows";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsLane } from "@/components/settings/settings-lane";
import { SettingsSection } from "@/components/settings/settings-section";
import {
  BUFFER_OPTIONS,
  durationLabel,
  MEETING_OPTIONS,
  NOTICE_OPTIONS,
  timeZoneLabel,
  timeZoneOptions,
  withValue,
} from "@/settings/scheduling-form";
import { useSchedulingForm } from "@/settings/use-scheduling-form";

export const SCHEDULING_DESCRIPTION =
  "When you're free. Avazal suggests times inside these hours.";

const FORM_ID = "scheduling-form";
const HOLDS_SWITCH = "scheduling-holds-busy";
const WORKING_HOURS_TITLE = "working-hours-title";
const MEETINGS_TITLE = "meetings-title";
const MEETING_SELECT = "w-35";

export function SchedulingForm({
  loading = false,
  preferences,
}: {
  readonly loading?: boolean;
  readonly preferences: SchedulingPreferences;
}) {
  const form = useSchedulingForm(preferences);
  return (
    <SettingsSection
      actions={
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
                disabled={loading || !dirty || !valid}
                form={FORM_ID}
                saving={submitting}
              />
            </>
          )}
        </form.Subscribe>
      }
      description={SCHEDULING_DESCRIPTION}
      section="scheduling"
    >
      {loading ? (
        <span className="sr-only" role="status">
          Loading scheduling preferences
        </span>
      ) : null}
      <SkeletonScope loading={loading}>
        <form
          className="flex flex-col gap-4"
          id={FORM_ID}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            form.handleSubmit();
          }}
        >
          <SettingsCard>
            <form.Field name="timeZone">
              {(field) => (
                <List.Row>
                  <List.Content>
                    <List.Title>Time zone</List.Title>
                  </List.Content>
                  <SettingsLane kind="control">
                    <OptionSelect
                      className="w-50"
                      label={timeZoneLabel}
                      name="Time zone"
                      onChange={field.handleChange}
                      options={timeZoneOptions(field.state.value)}
                      value={field.state.value}
                    />
                  </SettingsLane>
                </List.Row>
              )}
            </form.Field>
            <CalendarRow />
          </SettingsCard>
          <section aria-labelledby={WORKING_HOURS_TITLE}>
            <SettingsCard>
              <li className="flex flex-col py-1.5">
                <CardHeading
                  id={WORKING_HOURS_TITLE}
                  title="Working hours"
                  trailing="Split a day for lunch"
                />
                <form.Field name="workingHours">
                  {(field) => (
                    <WeekRows
                      empty="Unavailable"
                      id="working-hours"
                      noun="hours"
                      onChange={field.handleChange}
                      ranges={field.state.value}
                    />
                  )}
                </form.Field>
              </li>
              <form.Field name="focusBlocks">
                {(field) => (
                  <FocusTime
                    onChange={field.handleChange}
                    ranges={field.state.value}
                  />
                )}
              </form.Field>
            </SettingsCard>
          </section>
          <section aria-labelledby={MEETINGS_TITLE}>
            <SettingsCard>
              <li className="flex flex-col py-1.5">
                <CardHeading
                  className="h-8.5"
                  id={MEETINGS_TITLE}
                  title="Meetings"
                />
                <form.Field name="meetingMinutes">
                  {(field) => (
                    <HintRow
                      control={
                        <OptionSelect
                          className={MEETING_SELECT}
                          label={durationLabel}
                          name="Meeting length"
                          onChange={field.handleChange}
                          options={withValue(
                            MEETING_OPTIONS,
                            field.state.value
                          )}
                          value={field.state.value}
                        />
                      }
                      title="Length"
                    />
                  )}
                </form.Field>
                <form.Field name="bufferMinutes">
                  {(field) => (
                    <HintRow
                      control={
                        <OptionSelect
                          className={MEETING_SELECT}
                          label={durationLabel}
                          name="Buffer"
                          onChange={field.handleChange}
                          options={withValue(BUFFER_OPTIONS, field.state.value)}
                          value={field.state.value}
                        />
                      }
                      hint="before and after"
                      title="Buffer"
                    />
                  )}
                </form.Field>
                <form.Field name="minimumNoticeMinutes">
                  {(field) => (
                    <HintRow
                      control={
                        <OptionSelect
                          className={MEETING_SELECT}
                          label={durationLabel}
                          name="Minimum notice"
                          onChange={field.handleChange}
                          options={withValue(NOTICE_OPTIONS, field.state.value)}
                          value={field.state.value}
                        />
                      }
                      hint="soonest a meeting can start"
                      title="Minimum notice"
                    />
                  )}
                </form.Field>
                <form.Field name="holds">
                  {(field) => (
                    <HintRow
                      control={
                        <Switch
                          checked={field.state.value === "busy"}
                          id={HOLDS_SWITCH}
                          onCheckedChange={(busy) =>
                            field.handleChange(busy ? "busy" : "free")
                          }
                        />
                      }
                      hint={
                        field.state.value === "busy"
                          ? "On: holds block your calendar"
                          : "Off: others can still book over them"
                      }
                      htmlFor={HOLDS_SWITCH}
                      title="Show holds as busy"
                    />
                  )}
                </form.Field>
              </li>
            </SettingsCard>
          </section>
        </form>
      </SkeletonScope>
    </SettingsSection>
  );
}
