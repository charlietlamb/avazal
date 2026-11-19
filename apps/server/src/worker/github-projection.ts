import type {
  WorkDevelopment,
  WorkPull,
} from "@avazal/schema/tasks/work-development";

const sameTarget = (baseline: WorkPull | undefined, selected: WorkPull) =>
  baseline?.id === selected.id &&
  baseline.base === selected.base &&
  baseline.head === selected.head &&
  baseline.headRepositoryId === selected.headRepositoryId;

type SelectedPull = WorkPull | "unavailable" | undefined;

const projectMissingBranch = (
  previous: WorkDevelopment,
  selected: SelectedPull
): WorkDevelopment => {
  const missing = {
    ...previous,
    branchesDeleted: true,
    branchAbsenceVerified: true,
  };
  const baseline = previous.pulls.find(
    ({ id }) => id === previous.selectedPullId
  );
  const invalidated = {
    ...missing,
    attention: "identity" as const,
    branchMergeStatus: "invalidated" as const,
  };
  if (
    previous.attention === "identity" ||
    previous.branchMergeStatus === "invalidated" ||
    (previous.branchAbsenceVerified &&
      previous.branchMergeStatus !== "unverified" &&
      !(previous.branchesDeleted && baseline?.state === "merged"))
  ) {
    return invalidated;
  }
  if (selected === "unavailable") {
    return {
      ...missing,
      attention: "grant",
      branchMergeStatus: "unverified",
    };
  }
  if (selected?.state !== "merged" || !sameTarget(baseline, selected)) {
    return invalidated;
  }
  return {
    ...missing,
    attention: undefined,
    branchMergeStatus: undefined,
    pulls: previous.pulls.map((pull) =>
      pull.id === selected.id ? selected : pull
    ),
  };
};

export const reconcileGithubProjection = (
  previous: WorkDevelopment,
  current: Omit<WorkDevelopment, "version">,
  selected: SelectedPull
): WorkDevelopment => {
  if (current.branchesDeleted) {
    return projectMissingBranch(previous, selected);
  }
  if (previous.branchAbsenceVerified) {
    return {
      ...previous,
      branchesDeleted: false,
      attention: "identity",
      branchMergeStatus: "invalidated",
    };
  }
  if (selected === "unavailable") {
    return { ...previous, attention: "grant" };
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
