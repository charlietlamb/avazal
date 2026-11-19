import type {
  WorkDevelopment,
  WorkPull,
} from "@avazal/schema/tasks/work-development";

const sameSelection = (baseline: WorkPull | undefined, selected: WorkPull) =>
  baseline?.id === selected.id &&
  baseline.number === selected.number &&
  baseline.base === selected.base;

type SelectedPull = WorkPull | "unavailable" | "transient" | undefined;
type Observation = Omit<WorkDevelopment, "version"> | "unavailable";

export const reconcileGithubProjection = (
  previous: WorkDevelopment,
  current: Observation,
  selected: SelectedPull,
  recordedDeletionAt?: Date
): WorkDevelopment => {
  if (selected === "transient") {
    return previous;
  }
  const branch = current === "unavailable" ? previous : current;
  const absence =
    previous.branchAbsenceVerified ||
    branch.branchesDeleted ||
    recordedDeletionAt !== undefined;
  const observed = {
    ...previous,
    repository: branch.repository,
    url: branch.url,
    branchesDeleted: branch.branchesDeleted,
    ...(absence ? { branchAbsenceVerified: true } : {}),
  };
  const baseline = previous.pulls.find(
    ({ id }) => id === previous.selectedPullId
  );
  const exact =
    selected && selected !== "unavailable" && sameSelection(baseline, selected)
      ? selected
      : undefined;
  if (exact?.state === "merged") {
    return {
      ...observed,
      attention: undefined,
      pulls: previous.pulls.map((pull) =>
        pull.id === exact.id ? exact : pull
      ),
    };
  }
  if (current === "unavailable" || selected === "unavailable") {
    return { ...observed, attention: "grant" };
  }
  if (absence) {
    return { ...observed, attention: "identity" };
  }
  if (!previous.selectedPullId) {
    return { ...current, version: previous.version };
  }
  if (
    !exact ||
    baseline?.head !== exact.head ||
    baseline.headRepositoryId !== exact.headRepositoryId
  ) {
    return { ...observed, attention: "target" };
  }
  const pulls = current.pulls.filter(({ id }) => id !== exact.id);
  return {
    ...current,
    pulls: [exact, ...pulls],
    selectedPullId: exact.id,
    version: previous.version,
  };
};
