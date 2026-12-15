import { SettingsFrame } from "@avazal/ui/components/settings-frame/settings-frame";
import { OptionSelectRow } from "@/components/settings/forms/option-select-row";
import { CalendarRow } from "@/components/settings/scheduling/calendar-row";
import { timeZoneLabel } from "@/lib/time-zone-label";
import { timeZoneOptions } from "@/settings/scheduling/scheduling-form";
import type { SchedulingForm } from "@/settings/scheduling/use-scheduling-form";

export function TimeZoneCard({ form }: { readonly form: SchedulingForm }) {
  return (
    <SettingsFrame.Card>
      <form.Field name="timeZone">
        {(field) => (
          <OptionSelectRow
            label={timeZoneLabel}
            name="Time zone"
            onChange={field.handleChange}
            options={timeZoneOptions(field.state.value)}
            value={field.state.value}
          />
        )}
      </form.Field>
      <CalendarRow />
    </SettingsFrame.Card>
  );
}
