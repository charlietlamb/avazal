import type { LocalRunAccess } from "@avazal/schema/agents/local-run-access";
import { InlineError } from "@/components/errors/inline-error";
import { ChoiceRow } from "@/components/settings/agents/choice-row";
import { LocalRunMemberPicker } from "@/components/settings/agents/local-run-member-picker";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { useLocalRunSettings } from "@/settings/use-local-run-settings";

const labels: Record<LocalRunAccess, string> = {
  everyone: "Everyone",
  chosen: "Chosen members",
  only_me: "Only me",
};

export function LocalRunAccessCard() {
  const { query, change } = useLocalRunSettings();
  const row = (access: LocalRunAccess) => (
    <ChoiceRow
      description="Everyone allows all teammates; Chosen members allows the people you pick; Only me allows just you. You can always start runs. Runs are team-visible; only the starter steers or cancels, and teammates can answer."
      label="Who can start runs on this computer"
      labels={labels}
      onChange={(next) => {
        if (query.data !== undefined && !change.isPending) {
          change.mutate({ ...query.data, access: next });
        }
      }}
      value={access}
    />
  );
  return (
    <SettingsCard title="Local runs">
      <SettingsQueryState
        noun="local run access"
        placeholder={
          <>
            {row("everyone")}
            <LocalRunMemberPicker
              disabled={true}
              onChange={() => undefined}
              value={[]}
            />
          </>
        }
        query={query}
      >
        {({ access, members }) => (
          <>
            {row(access)}
            <LocalRunMemberPicker
              disabled={access !== "chosen" || change.isPending}
              onChange={(next) => change.mutate({ access, members: next })}
              value={members}
            />
          </>
        )}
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
