import { List } from "@avazal/ui/components/list";
import { OptionSelect } from "@/components/settings/option-select";
import { CalendarRow } from "@/components/settings/scheduling/calendar-row";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsLane } from "@/components/settings/settings-lane";
import { timeZoneLabel, timeZoneOptions } from "@/settings/scheduling-form";
import type { SchedulingForm } from "@/settings/use-scheduling-form";

export function TimeZoneCard({ form }: { readonly form: SchedulingForm }) {
  return (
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
  );
}
