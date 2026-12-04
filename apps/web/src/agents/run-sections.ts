import type { RunState } from "@avazal/harnesses/schema/run-state";
import type { RunView } from "@avazal/schema/agents/runs/run";

const SECTION_OF = {
  needs_input: "needs",
  working: "running",
  queued: "running",
  review: "recent",
  cancelled: "recent",
  failed: "recent",
  done: "history",
  undone: "history",
} as const satisfies Record<RunState, string>;

type RunSectionId = (typeof SECTION_OF)[RunState];

export interface RunSection {
  readonly id: RunSectionId;
  readonly label: string;
  readonly runs: readonly RunView[];
}

const LABELS = {
  needs: "Needs you",
  running: "Running",
  recent: "Recent",
  history: "History",
} as const;

const RECENT_LIMIT = 5;

export const groupRuns = (
  runs: readonly RunView[],
  query = ""
): readonly RunSection[] => {
  const sections: Record<RunSectionId, RunView[]> = {
    needs: [],
    running: [],
    recent: [],
    history: [],
  };

  for (const run of runs.toSorted(
    (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()
  )) {
    const section = SECTION_OF[run.state];
    if (section === "recent" && sections.recent.length === RECENT_LIMIT) {
      sections.history.push(run);
    } else {
      sections[section].push(run);
    }
  }

  return (Object.keys(LABELS) as RunSectionId[]).flatMap((id) => {
    const matches = sections[id].filter((run) =>
      run.title.toLowerCase().includes(query)
    );
    return matches.length === 0
      ? []
      : [{ id, label: LABELS[id], runs: matches }];
  });
};
