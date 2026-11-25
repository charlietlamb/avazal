import type { RunView } from "@avazal/schema/agents/runs/run";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { SidebarSection } from "@avazal/ui/components/sidebar-section/sidebar-section";
import { PLACEHOLDER_SECTIONS } from "@/agents/run-placeholders";
import type { RunSection as Section } from "@/agents/run-sections";
import { RunSection } from "@/components/agents/sidebar/run-section";

const IGNORE = () => undefined;

function Sections({
  onSelect = IGNORE,
  sections,
  selectedId = null,
}: {
  readonly onSelect?: (id: RunView["id"]) => void;
  readonly sections: readonly Section[];
  readonly selectedId?: RunView["id"] | null;
}) {
  return sections.map((section) => (
    <RunSection
      key={section.id}
      onSelect={onSelect}
      section={section}
      selectedId={selectedId}
    />
  ));
}

export function RunListSkeleton() {
  return (
    <SidebarSection.Skeleton data-runs-skeleton="" label="Loading runs">
      <Sections sections={PLACEHOLDER_SECTIONS} />
    </SidebarSection.Skeleton>
  );
}

export function RunList({
  filtering,
  onSelect,
  sections,
  selectedId,
}: {
  readonly filtering: boolean;
  readonly onSelect: (id: RunView["id"]) => void;
  readonly sections: readonly Section[];
  readonly selectedId: RunView["id"] | null;
}) {
  if (sections.length > 0) {
    return (
      <Sections
        onSelect={onSelect}
        sections={sections}
        selectedId={selectedId}
      />
    );
  }
  if (filtering) {
    return (
      <p className="mt-3 px-2 text-ink-muted text-xs leading-4">
        No matching runs.
      </p>
    );
  }
  return (
    <EmptyState data-runs-empty="" variant="sidebar">
      <EmptyState.Title>No runs yet</EmptyState.Title>
      <EmptyState.Description>
        Runs you start here, or from a thread with an agent, show up in this
        list.
      </EmptyState.Description>
    </EmptyState>
  );
}
