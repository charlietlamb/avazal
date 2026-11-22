import type { RunView } from "@avazal/schema/agents/runs/run";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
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
    <div aria-label="Loading runs" data-runs-skeleton="" role="status">
      <SkeletonScope>
        <Sections sections={PLACEHOLDER_SECTIONS} />
      </SkeletonScope>
    </div>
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
    <div className="mt-3 flex flex-col gap-1 px-2" data-runs-empty="">
      <p className="font-medium text-ink-body text-label">No runs yet</p>
      <p className="text-ink-faint text-xs leading-4">
        Runs you start here, or from a thread with an agent, show up in this
        list.
      </p>
    </div>
  );
}
