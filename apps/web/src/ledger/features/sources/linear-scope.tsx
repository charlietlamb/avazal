import { plural } from "@avazal/ui/lib/text/plural";
import { useSuspenseQuery } from "@tanstack/react-query";
import type { LinearTeam } from "@/ledger/api/contract/linear";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";
import { ScopePicker } from "@/ledger/features/sources/scope-picker";
import { useLinearTeamSave } from "@/ledger/features/sources/use-linear-team-save";
import { linearTeamsOptions } from "@/ledger/queries/linear-queries";

const itemOf = (team: LinearTeam): ScopeItem => ({
  id: team.id,
  name: team.name,
  selected: team.selected,
  meta: `${team.key} · ${plural(team.issueCount, "issue")}`,
});

export function LinearScope({
  organizationId,
  manager,
}: {
  readonly organizationId: string;
  readonly manager: boolean;
}) {
  const { data } = useSuspenseQuery(linearTeamsOptions(organizationId));
  const save = useLinearTeamSave(organizationId);
  return (
    <ScopePicker
      disabled={!manager}
      items={data.items.map(itemOf)}
      label="Teams"
      noun="teams"
      onToggle={(item, selected) =>
        save.mutate({ team: item.id, name: item.name, selected })
      }
    />
  );
}
