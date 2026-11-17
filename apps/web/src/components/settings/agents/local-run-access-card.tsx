import type { LocalRunAccess } from "@avazal/schema/agents/local-run-access";
import { InlineError } from "@/components/errors/inline-error";
import { ChoiceRow } from "@/components/settings/agents/choice-row";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { useLocalRunSettings } from "@/settings/use-local-run-settings";

const labels: Record<LocalRunAccess, string> = {
  everyone: "Everyone",
  only_me: "Only me",
};

export function LocalRunAccessCard() {
  const { query, change } = useLocalRunSettings();
  const row = (access: LocalRunAccess) => (
    <ChoiceRow
      description="Everyone lets teammates start runs on your computer; Only me limits starts to you. Runs are team-visible; only the starter can steer or cancel, and teammates can answer."
      label="Who can start runs on this computer"
      labels={labels}
      onChange={(next) => {
        if (query.data !== undefined && !change.isPending) {
          change.mutate({ access: next });
        }
      }}
      value={access}
    />
  );
  return (
    <SettingsCard title="Local runs">
      <SettingsQueryState
        noun="local run access"
        placeholder={row("everyone")}
        query={query}
      >
        {({ access }) => row(access)}
      </SettingsQueryState>
      {change.isError && (
        <InlineError
          error={change.error}
          onRetry={() => {
            if (change.variables !== undefined) {
              change.mutate(change.variables);
            }
          }}
          subject="local run access"
        />
      )}
    </SettingsCard>
  );
}
