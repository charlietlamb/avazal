import { List } from "@avazal/ui/components/list/list";
import { OptionSelect } from "@/components/settings/forms/option-select";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import {
  BUFFER_OPTIONS,
  durationLabel,
  MEETING_OPTIONS,
  NOTICE_OPTIONS,
  withValue,
} from "@/settings/scheduling/scheduling-form";
import type { SchedulingForm } from "@/settings/scheduling/use-scheduling-form";

const DURATIONS = [
  {
    name: "meetingMinutes",
    title: "Length",
    description: "How long a suggested meeting runs.",
    options: MEETING_OPTIONS,
  },
  {
    name: "bufferMinutes",
    title: "Buffer",
    description: "Free time kept before and after each meeting.",
    options: BUFFER_OPTIONS,
  },
  {
    name: "minimumNoticeMinutes",
    title: "Minimum notice",
    description: "The soonest a meeting can start.",
    options: NOTICE_OPTIONS,
  },
] as const;

export function MeetingsCard({ form }: { readonly form: SchedulingForm }) {
  return (
    <SettingsCard title="Meetings">
      {DURATIONS.map((duration) => (
        <form.Field key={duration.name} name={duration.name}>
          {(field) => (
            <List.Row>
              <List.Content>
                <List.Title>{duration.title}</List.Title>
                <List.Description>{duration.description}</List.Description>
              </List.Content>
              <SettingsLane kind="control">
                <OptionSelect
                  label={durationLabel}
                  name={duration.title}
                  onChange={field.handleChange}
                  options={withValue(duration.options, field.state.value)}
                  value={field.state.value}
                />
              </SettingsLane>
            </List.Row>
          )}
        </form.Field>
      ))}
    </SettingsCard>
  );
}
