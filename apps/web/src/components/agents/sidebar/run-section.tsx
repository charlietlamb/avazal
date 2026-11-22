import type { RunView } from "@avazal/schema/agents/runs/run";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { useState } from "react";
import { type RunSection as Section, shownRuns } from "@/agents/run-sections";
import { useNow } from "@/agents/use-now";
import { RunRow } from "@/components/agents/sidebar/run-row";
import { RunSectionHeading } from "@/components/agents/sidebar/run-section-heading";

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
  const hidden = section.runs.length - runs.length;
  return (
    <section className="flex flex-col" data-section={section.id}>
      <RunSectionHeading section={section} />
      <ul aria-label={section.label} className="flex flex-col">
        {runs.map((run) => (
          <RunRow
            active={run.id === selectedId}
            key={run.id}
            now={now}
            onSelect={onSelect}
            run={run}
          />
        ))}
        {hidden > 0 ? (
          <SidebarItem>
            <SidebarItem.Button
              className="h-7 pl-8 text-ink-muted text-xs"
              onClick={() => setExpanded(true)}
            >
              Show {hidden} more
            </SidebarItem.Button>
          </SidebarItem>
        ) : null}
      </ul>
    </section>
  );
}
