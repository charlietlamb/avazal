import { SettingsCard } from "@/components/settings/layout/settings-card";
import { CardHeading } from "@/components/settings/scheduling/card-heading";
import { FocusTime } from "@/components/settings/scheduling/focus-time";
import { WeekRows } from "@/components/settings/scheduling/week-rows";
import type { SchedulingForm } from "@/settings/scheduling/use-scheduling-form";

const WORKING_HOURS_TITLE = "working-hours-title";

export function WorkingHoursCard({ form }: { readonly form: SchedulingForm }) {
  return (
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
  );
}
