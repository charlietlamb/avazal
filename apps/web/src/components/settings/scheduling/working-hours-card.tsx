import { SettingsCard } from "@/components/settings/layout/settings-card";
import { FocusTime } from "@/components/settings/scheduling/focus-time";
import { WeekRows } from "@/components/settings/scheduling/week-rows";
import type { SchedulingForm } from "@/settings/scheduling/use-scheduling-form";

export function WorkingHoursCard({ form }: { readonly form: SchedulingForm }) {
  return (
    <SettingsCard title="Working hours">
      <li className="flex flex-col py-2">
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
          <FocusTime onChange={field.handleChange} ranges={field.state.value} />
        )}
      </form.Field>
    </SettingsCard>
  );
}
