import { List } from "@avazal/ui/components/list/list";
import { SettingsFrame } from "@avazal/ui/components/settings-frame/settings-frame";
import { OptionSelect } from "@/components/settings/forms/option-select";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { CalendarRow } from "@/components/settings/scheduling/calendar-row";
import { timeZoneLabel } from "@/lib/time-zone-label";
import { timeZoneOptions } from "@/settings/scheduling/scheduling-form";
import type { SchedulingForm } from "@/settings/scheduling/use-scheduling-form";

export function TimeZoneCard({ form }: { readonly form: SchedulingForm }) {
  return (
    <SettingsFrame.Card>
      <form.Field name="timeZone">
        {(field) => (
          <List.Row>
            <List.Content>
              <List.Title>Time zone</List.Title>
            </List.Content>
            <SettingsLane kind="control">
              <OptionSelect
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
    </SettingsFrame.Card>
  );
}
