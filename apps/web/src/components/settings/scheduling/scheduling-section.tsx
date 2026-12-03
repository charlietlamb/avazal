import {
  defaultPreferences,
  UTC,
} from "@avazal/scheduling/domain/default-preferences";
import { useQuery } from "@tanstack/react-query";
import { InlineError } from "@/components/errors/inline-error";
import { SettingsSection } from "@/components/settings/layout/settings-section";
import { SchedulingForm } from "@/components/settings/scheduling/scheduling-form";
import { schedulingPreferencesQuery } from "@/settings/api/settings-queries";

const PLACEHOLDER = defaultPreferences(UTC);

export function SchedulingSection() {
  const query = useQuery(schedulingPreferencesQuery);
  if (query.data === undefined && query.error) {
    return (
      <SettingsSection section="scheduling">
        <InlineError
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
