import { Switch } from "@avazal/ui/components/inputs/switch";
import { OptionSelect } from "@/components/settings/forms/option-select";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { CardHeading } from "@/components/settings/scheduling/card-heading";
import { HintRow } from "@/components/settings/scheduling/hint-row";
import {
  BUFFER_OPTIONS,
  durationLabel,
  MEETING_OPTIONS,
  NOTICE_OPTIONS,
  withValue,
} from "@/settings/scheduling/scheduling-form";
import type { SchedulingForm } from "@/settings/scheduling/use-scheduling-form";

const HOLDS_SWITCH = "scheduling-holds-busy";
const MEETINGS_TITLE = "meetings-title";
const MEETING_SELECT = "w-35";

const DURATIONS = [
  {
    name: "meetingMinutes",
    label: "Meeting length",
    title: "Length",
    hint: undefined,
    options: MEETING_OPTIONS,
  },
  {
    name: "bufferMinutes",
    label: "Buffer",
    title: "Buffer",
    hint: "before and after",
    options: BUFFER_OPTIONS,
  },
  {
    name: "minimumNoticeMinutes",
    label: "Minimum notice",
    title: "Minimum notice",
    hint: "soonest a meeting can start",
    options: NOTICE_OPTIONS,
  },
] as const;

export function MeetingsCard({ form }: { readonly form: SchedulingForm }) {
  return (
    <section aria-labelledby={MEETINGS_TITLE}>
      <SettingsCard>
        <li className="flex flex-col py-1.5">
          <CardHeading className="h-8.5" id={MEETINGS_TITLE} title="Meetings" />
          {DURATIONS.map((duration) => (
            <form.Field key={duration.name} name={duration.name}>
              {(field) => (
                <HintRow
                  control={
                    <OptionSelect
                      className={MEETING_SELECT}
                      label={durationLabel}
                      name={duration.label}
                      onChange={field.handleChange}
                      options={withValue(duration.options, field.state.value)}
                      value={field.state.value}
                    />
                  }
                  hint={duration.hint}
                  title={duration.title}
                />
              )}
            </form.Field>
          ))}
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
  );
}
