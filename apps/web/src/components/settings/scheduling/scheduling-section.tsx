import {
  defaultPreferences,
  UTC,
} from "@avazal/scheduling/default-preferences";
import { useQuery } from "@tanstack/react-query";
import { InlineError } from "@/components/errors/inline-error";
import {
  SCHEDULING_DESCRIPTION,
  SchedulingForm,
} from "@/components/settings/scheduling/scheduling-form";
import { SettingsSection } from "@/components/settings/settings-section";
import { schedulingPreferencesQuery } from "@/settings/settings-queries";

const PLACEHOLDER = defaultPreferences(UTC);

export function SchedulingSection() {
  const query = useQuery(schedulingPreferencesQuery);
  if (query.data === undefined && query.error) {
    return (
      <SettingsSection
        description={SCHEDULING_DESCRIPTION}
        section="scheduling"
      >
        <InlineError
          className="leading-5"
          error={query.error}
          onRetry={() => query.refetch()}
          subject="scheduling preferences"
        />
      </SettingsSection>
    );
  }
  return (
    <SchedulingForm
      key={query.data === undefined ? "loading" : "ready"}
      loading={query.data === undefined}
      preferences={query.data ?? PLACEHOLDER}
    />
  );
}
