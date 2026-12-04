import type { RunView } from "@avazal/schema/agents/runs/run";
import { PanelFrame } from "@avazal/ui/components/panel-frame/panel-frame";
import { SearchField } from "@avazal/ui/components/search-field/search-field";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { useForm, useStore } from "@tanstack/react-form";
import { type UseQueryResult, useQuery } from "@tanstack/react-query";
import { runsByAgent } from "@/agents/run-agent";
import { groupRuns } from "@/agents/run-sections";
import { AgentsNav } from "@/components/agents/sidebar/agents-nav";
import { AgentsSidebarHead } from "@/components/agents/sidebar/agents-sidebar-head";
import { RunList, RunListSkeleton } from "@/components/agents/sidebar/run-list";
import { InlineError } from "@/components/errors/inline-error";
import { agentIdentitiesQuery } from "@/settings/api/settings-queries";

export function AgentsSidebar({
  agent,
  agents,
  canStart,
  onNewRun,
  onSelect,
  runs,
  selectedId,
  toFix,
}: {
  readonly agent: string | null;
  readonly agents: number;
  readonly canStart: boolean;
  readonly onNewRun: () => void;
  readonly onSelect: (id: RunView["id"]) => void;
  readonly runs: UseQueryResult<readonly RunView[]>;
  readonly selectedId: RunView["id"] | null;
  readonly toFix: number;
}) {
  const form = useForm({ defaultValues: { filtering: false, search: "" } });
  const { filtering, query } = useStore(form.store, (state) => ({
    filtering: state.values.filtering,
    query: state.values.filtering
      ? state.values.search.trim().toLowerCase()
      : "",
  }));
  const identities = useQuery({
    ...agentIdentitiesQuery,
    enabled: agent !== null,
  });
  const list = () => {
    if (runs.data !== undefined) {
      return (
        <RunList
          filtering={query !== ""}
          onSelect={onSelect}
          sections={groupRuns(
            runsByAgent(runs.data, agent, identities.data ?? []),
            query
          )}
          selectedId={selectedId}
        />
      );
    }
    return runs.isError ? (
      <InlineError
        className="mt-3"
        error={runs.error}
        onRetry={() => runs.refetch()}
        subject="runs"
      />
    ) : (
      <RunListSkeleton />
    );
  };
  return (
    <PanelFrame.Sidebar
      aria-label="Agents navigation"
      className="pt-0"
      render={<aside />}
    >
      <AgentsSidebarHead
        filtering={filtering}
        onToggleFilter={() => form.setFieldValue("filtering", !filtering)}
      />
      <div className="flex min-h-0 flex-1 flex-col px-2">
        {filtering ? (
          <form.Field name="search">
            {(field) => (
              <SearchField className="mb-1.5 h-7 w-full shrink-0">
                <SearchField.Icon render={<MagnifyingGlassIcon />} />
                <SearchField.Input
                  autoFocus
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      form.reset();
                    }
                  }}
                  onValue={field.handleChange}
                  placeholder="Filter runs"
                  value={field.state.value}
                />
              </SearchField>
            )}
          </form.Field>
        ) : null}
        <AgentsNav
          agents={agents}
          canStart={canStart}
          onNewRun={onNewRun}
          toFix={toFix}
        />
        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto pb-3">
          {list()}
        </div>
      </div>
    </PanelFrame.Sidebar>
  );
}
