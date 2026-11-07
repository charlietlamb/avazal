import type { SchedulingPreferences } from "@avazal/schema/calendar/scheduling";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { FormSaveActions } from "@/components/settings/forms/form-save-actions";
import { SettingsSection } from "@/components/settings/layout/settings-section";
import { MeetingsCard } from "@/components/settings/scheduling/meetings-card";
import { TimeZoneCard } from "@/components/settings/scheduling/time-zone-card";
import { WorkingHoursCard } from "@/components/settings/scheduling/working-hours-card";
import { useSchedulingForm } from "@/settings/scheduling/use-scheduling-form";

export const SCHEDULING_DESCRIPTION =
  "When you're free. Avazal suggests times inside these hours.";

const FORM_ID = "scheduling-form";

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
      actions={<FormSaveActions disabled={loading} form={form} id={FORM_ID} />}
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
          <TimeZoneCard form={form} />
          <WorkingHoursCard form={form} />
          <MeetingsCard form={form} />
        </form>
      </SkeletonScope>
    </SettingsSection>
  );
}
