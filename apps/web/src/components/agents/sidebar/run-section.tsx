import type { RunView } from "@avazal/schema/agents/runs/run";
import type { RunSection as Section } from "@/agents/run-sections";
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
  return (
    <section className="flex flex-col pt-2">
      <RunSectionHeading section={section} />
      <ul aria-label={section.label} className="flex flex-col">
        {section.runs.map((run) => (
          <RunRow
            active={run.id === selectedId}
            key={run.id}
            now={now}
            onSelect={onSelect}
            run={run}
          />
        ))}
      </ul>
    </section>
  );
}
