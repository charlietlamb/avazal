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

const firstMissingAt = (previous: WorkDevelopment, observedMissingAt: Date) => {
  const observedAt = observedMissingAt.toISOString();
  return previous.branchMissingAt && previous.branchMissingAt < observedAt
    ? previous.branchMissingAt
    : observedAt;
};

const mergedBeforeAbsence = (pull: WorkPull, missingAt: string) =>
  pull.mergedAt !== null &&
  Math.floor(Date.parse(pull.mergedAt) / 1000) <
    Math.floor(Date.parse(missingAt) / 1000);

const projectMissingBranch = (
  previous: WorkDevelopment,
  selected: SelectedPull,
  observedMissingAt: Date
): WorkDevelopment => {
  const branchMissingAt = firstMissingAt(previous, observedMissingAt);
  const missing = {
    ...previous,
    branchesDeleted: true,
    branchAbsenceVerified: true,
    branchMissingAt,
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
      !previous.branchMissingAt &&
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
  if (
    selected?.state !== "merged" ||
    !sameTarget(baseline, selected) ||
    !mergedBeforeAbsence(selected, branchMissingAt)
  ) {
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
  selected: SelectedPull,
  observedMissingAt: Date
): WorkDevelopment => {
  if (current.branchesDeleted) {
    return projectMissingBranch(previous, selected, observedMissingAt);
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
