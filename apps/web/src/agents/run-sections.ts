import type { RunState } from "@avazal/schema/agents/runs/events";
import type { RunView } from "@avazal/schema/agents/runs/run";

type RunSectionId = "needs" | "running" | "idle" | "failed";

export interface RunSection {
  readonly id: RunSectionId;
  readonly label: string;
  readonly runs: readonly RunView[];
}

const SECTION_OF: Readonly<Record<RunState, RunSectionId | null>> = {
  needs_input: "needs",
  working: "running",
  queued: "running",
  review: "idle",
  cancelled: "idle",
  failed: "failed",
  done: null,
  undone: null,
};

const SECTIONS: readonly { id: RunSectionId; label: string }[] = [
  { id: "needs", label: "Needs you" },
  { id: "running", label: "Running" },
  { id: "idle", label: "Idle" },
  { id: "failed", label: "Failed" },
];

const newest = (a: RunView, b: RunView) =>
  b.updatedAt.getTime() - a.updatedAt.getTime();

export const groupRuns = (runs: readonly RunView[]): readonly RunSection[] =>
  SECTIONS.map(({ id, label }) => ({
    id,
    label,
    runs: runs.filter((run) => SECTION_OF[run.state] === id).toSorted(newest),
  })).filter((section) => section.runs.length > 0);

const IDLE_SHOWN = 5;

export const shownRuns = (
  section: RunSection,
  selectedId: RunView["id"] | null,
  expanded: boolean
) => {
  const capped =
    section.id === "idle" &&
    !expanded &&
    section.runs.findIndex((run) => run.id === selectedId) < IDLE_SHOWN;
  return capped ? section.runs.slice(0, IDLE_SHOWN) : section.runs;
};
