import type { RunState } from "@avazal/schema/agents/runs/events";
import type { RunView } from "@avazal/schema/agents/runs/run";

type RunSectionId = "needs" | "running" | "idle" | "failed" | "archived";

export interface RunSection {
  readonly id: RunSectionId;
  readonly label: string;
  readonly runs: readonly RunView[];
}

const SECTION_OF: Readonly<Record<RunState, RunSectionId>> = {
  needs_input: "needs",
  working: "running",
  queued: "running",
  review: "idle",
  cancelled: "idle",
  failed: "failed",
  done: "archived",
};

const SECTIONS: readonly { id: RunSectionId; label: string }[] = [
  { id: "needs", label: "Needs you" },
  { id: "running", label: "Running" },
  { id: "idle", label: "Idle" },
  { id: "failed", label: "Failed" },
  { id: "archived", label: "Archived" },
];

const newest = (a: RunView, b: RunView) =>
  b.updatedAt.getTime() - a.updatedAt.getTime();

export const groupRuns = (runs: readonly RunView[]): readonly RunSection[] =>
  SECTIONS.map(({ id, label }) => ({
    id,
    label,
    runs: runs.filter((run) => SECTION_OF[run.state] === id).toSorted(newest),
  })).filter((section) => section.runs.length > 0);
