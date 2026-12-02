import type { RunView } from "@avazal/schema/agents/runs/run";
import { SidebarSection } from "@avazal/ui/components/sidebar-section/sidebar-section";
import type { RunSection as Section } from "@/agents/run-sections";
import { useNow } from "@/agents/use-now";
import { RunRow } from "@/components/agents/sidebar/run-row";

export function RunSection({
  disclosure,
  onSelect,
  section,
  selectedId,
}: {
  readonly disclosure?: {
    readonly folded: boolean;
    readonly onToggle: () => void;
  };
  readonly onSelect: (id: RunView["id"]) => void;
  readonly section: Section;
  readonly selectedId: RunView["id"] | null;
}) {
  const now = useNow();
  const history = section.id === "history";
  const count = section.id === "needs" || section.id === "running";
  return (
    <SidebarSection
      className={
        history ? "mt-3 border-border-subtle border-t pt-1" : undefined
      }
      count={count ? section.runs.length : undefined}
      data-section={section.id}
      folded={disclosure?.folded}
      label={section.label}
      onToggle={disclosure?.onToggle}
    >
      {section.runs.map((run) => (
        <RunRow
          active={run.id === selectedId}
          key={run.id}
          now={now}
          onSelect={onSelect}
          run={run}
        />
      ))}
    </SidebarSection>
  );
}
