import type { RunSection } from "@/agents/run-sections";

export function RunSectionHeading({
  section,
}: {
  readonly section: RunSection;
}) {
  return (
    <h2 className="mt-3 flex h-7 shrink-0 items-center gap-1.5 px-2 font-medium text-ink-muted text-xs">
      <span>{section.label}</span>
      <span className="text-ink-faint tabular-nums">{section.runs.length}</span>
    </h2>
  );
}
