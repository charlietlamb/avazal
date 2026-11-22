import type { RunView } from "@avazal/schema/agents/runs/run";
import { SidebarSection } from "@avazal/ui/components/sidebar-section/sidebar-section";
import { useState } from "react";
import { type RunSection as Section, shownRuns } from "@/agents/run-sections";
import { useNow } from "@/agents/use-now";
import { RunRow } from "@/components/agents/sidebar/run-row";

export function RunSection({
  onSelect,
  section,
  selectedId,
}: {
  readonly onSelect: (id: RunView["id"]) => void;
  readonly section: Section;
  readonly selectedId: RunView["id"] | null;
}) {
  const now = useNow();
  const [expanded, setExpanded] = useState(false);
  const runs = shownRuns(section, selectedId, expanded);
  return (
    <SidebarSection
      count={section.runs.length}
      data-section={section.id}
      label={section.label}
    >
      {runs.map((run) => (
        <RunRow
          active={run.id === selectedId}
          key={run.id}
          now={now}
          onSelect={onSelect}
          run={run}
        />
      ))}
      <SidebarSection.More
        hidden={section.runs.length - runs.length}
        onShow={() => setExpanded(true)}
      />
    </SidebarSection>
  );
}
