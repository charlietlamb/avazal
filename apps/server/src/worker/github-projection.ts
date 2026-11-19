import type {
  WorkDevelopment,
  WorkPull,
} from "@avazal/schema/tasks/work-development";

const sameTarget = (baseline: WorkPull | undefined, selected: WorkPull) =>
  baseline?.id === selected.id &&
  baseline.base === selected.base &&
  baseline.head === selected.head &&
  baseline.headRepositoryId === selected.headRepositoryId;

const projectMissingBranch = (
  previous: WorkDevelopment,
  selected: WorkPull | undefined
): WorkDevelopment => {
  const missing = {
    ...previous,
    branchesDeleted: true,
    branchAbsenceVerified: true,
  };
  if (previous.attention === "identity") {
    return missing;
  }
  const baseline = previous.pulls.find(
    ({ id }) => id === previous.selectedPullId
  );
  if (
    selected?.state !== "merged" ||
    !sameTarget(baseline, selected) ||
    (previous.branchAbsenceVerified && baseline?.state !== "merged")
  ) {
    return {
      ...missing,
      attention: "identity",
    };
  }
  return {
    ...missing,
    attention: undefined,
    pulls: previous.pulls.map((pull) =>
      pull.id === selected.id ? selected : pull
    ),
  };
};

export const reconcileGithubProjection = (
  previous: WorkDevelopment,
  current: Omit<WorkDevelopment, "version">,
  selected: WorkPull | undefined
): WorkDevelopment => {
  if (current.branchesDeleted) {
    return projectMissingBranch(previous, selected);
  }
  if (previous.branchAbsenceVerified) {
    return { ...previous, branchesDeleted: false, attention: "identity" };
  }
  if (!previous.selectedPullId) {
    const selectedPullId = current.selectedPullId;
    return { ...current, selectedPullId, version: previous.version };
  }
  const baseline = previous.pulls.find(
    ({ id }) => id === previous.selectedPullId
  );
  if (!(selected && sameTarget(baseline, selected))) {
    return {
      ...previous,
      branchesDeleted: current.branchesDeleted,
      attention: "target",
    };
  }
  const pulls = current.pulls.filter(({ id }) => id !== selected.id);
  return {
    ...current,
    pulls: [selected, ...pulls],
    selectedPullId: selected.id,
    version: previous.version,
  };
};
