import type { RunView } from "@avazal/schema/agents/runs/run";
import { SearchField } from "@avazal/ui/components/search-field/search-field";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { useForm, useStore } from "@tanstack/react-form";
import { groupRuns } from "@/agents/run-sections";
import { AgentsNav } from "@/components/agents/sidebar/agents-nav";
import {
  CollapsedRunSection,
  RunSection,
} from "@/components/agents/sidebar/run-section";
import { SIDEBAR_PANEL } from "@/components/shell/app-sidebar-style";

export function AgentsSidebar({
  canStart,
  onNewRun,
  onSelect,
  runs,
  selectedId,
  toFix,
}: {
  readonly canStart: boolean;
  readonly onNewRun: () => void;
  readonly onSelect: (id: RunView["id"]) => void;
  readonly runs: readonly RunView[];
  readonly selectedId: RunView["id"] | null;
  readonly toFix: number;
}) {
  const form = useForm({ defaultValues: { search: "" } });
  const query = useStore(form.store, (state) =>
    state.values.search.trim().toLowerCase()
  );
  const sections = groupRuns(
    runs.filter((run) => run.title.toLowerCase().includes(query))
  );
  return (
    <aside aria-label="Agents navigation" className={SIDEBAR_PANEL}>
      <div className="flex min-h-0 flex-1 flex-col gap-1.5 pt-1.5 pr-5 pl-2">
        <div className="flex h-7 shrink-0 items-center pl-2.5">
          <h1 className="font-semibold text-ink text-label">Agents</h1>
        </div>
        <form.Field name="search">
          {(field) => (
            <SearchField className="h-7 w-full">
              <SearchField.Icon render={<MagnifyingGlassIcon />} />
              <SearchField.Input
                onValue={field.handleChange}
                placeholder="Filter runs"
                value={field.state.value}
              />
            </SearchField>
          )}
        </form.Field>
        <AgentsNav canStart={canStart} onNewRun={onNewRun} toFix={toFix} />
        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto">
          {sections.map((section) =>
            section.id === "archived" ? (
              <CollapsedRunSection
                key={section.id}
                onSelect={onSelect}
                section={section}
                selectedId={selectedId}
              />
            ) : (
              <RunSection
                key={section.id}
                onSelect={onSelect}
                section={section}
                selectedId={selectedId}
              />
            )
          )}
          {sections.length === 0 ? (
            <p className="px-2.5 py-4 text-ink-muted text-label">
              {query === "" ? "Runs will appear here." : "No matching runs."}
            </p>
          ) : null}
        </div>
      </div>
    </aside>
  );
}
