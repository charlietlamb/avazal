import {
  defaultPreferences,
  UTC,
} from "@avazal/scheduling/default-preferences";
import { useQuery } from "@tanstack/react-query";
import { SchedulingForm } from "@/components/settings/scheduling/scheduling-form";
import { SettingsQueryState } from "@/components/settings/settings-query-state";
import { SettingsSection } from "@/components/settings/settings-section";
import { schedulingPreferencesQuery } from "@/settings/settings-queries";

const PLACEHOLDER = defaultPreferences(UTC);

export function SchedulingSection() {
  const query = useQuery(schedulingPreferencesQuery);
  return (
    <SettingsSection
      description="When you're free to meet. Avazal uses this to suggest times in scheduling drafts."
      section="scheduling"
    >
      <SettingsQueryState
        noun="scheduling preferences"
        placeholder={<SchedulingForm disabled preferences={PLACEHOLDER} />}
        query={query}
      >
        {(preferences) => <SchedulingForm preferences={preferences} />}
      </SettingsQueryState>
    </SettingsSection>
  );
}
