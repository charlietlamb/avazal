import type { RunView } from "@avazal/schema/agents/runs/run";
import {
  Disclosure,
  DisclosurePanel,
  DisclosureTrigger,
} from "@avazal/ui/components/disclosure";
import { CaretRightIcon } from "@phosphor-icons/react";
import type { RunSection as Section } from "@/agents/run-sections";
import { useNow } from "@/agents/use-now";
import { RunRow } from "@/components/agents/sidebar/run-row";
import { RunSectionHeading } from "@/components/agents/sidebar/run-section-heading";

interface SectionProps {
  readonly onSelect: (id: RunView["id"]) => void;
  readonly section: Section;
  readonly selectedId: RunView["id"] | null;
}

function Rows({ onSelect, section, selectedId }: SectionProps) {
  const now = useNow();
  return (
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
  );
}

export function RunSection(props: SectionProps) {
  return (
    <section className="flex flex-col pt-2">
      <RunSectionHeading section={props.section} />
      <Rows {...props} />
    </section>
  );
}

export function CollapsedRunSection(props: SectionProps) {
  return (
    <Disclosure className="flex flex-col pt-2">
      <DisclosureTrigger className="rounded-sm text-left">
        <RunSectionHeading section={props.section}>
          <CaretRightIcon
            aria-hidden="true"
            className="size-2.5 transition-transform group-data-panel-open/disclosure:rotate-90 motion-reduce:transition-none"
          />
        </RunSectionHeading>
      </DisclosureTrigger>
      <DisclosurePanel>
        <Rows {...props} />
      </DisclosurePanel>
    </Disclosure>
  );
}
