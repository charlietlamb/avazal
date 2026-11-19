import type {
  WorkDevelopment,
  WorkPull,
} from "@avazal/schema/tasks/work-development";

const sameTarget = (baseline: WorkPull | undefined, selected: WorkPull) =>
  baseline?.id === selected.id &&
  baseline.base === selected.base &&
  baseline.head === selected.head &&
  baseline.headRepositoryId === selected.headRepositoryId;

type SelectedPull = WorkPull | "unavailable" | "transient" | undefined;

const firstMissingAt = (...timestamps: (string | undefined)[]) =>
  timestamps.reduce<string | undefined>(
    (earliest, time) =>
      time && (!earliest || time < earliest) ? time : earliest,
    undefined
  );

const timestampSeconds = (time: string) => Math.floor(Date.parse(time) / 1000);

const projectMissingBranch = (
  previous: WorkDevelopment,
  selected: SelectedPull,
  branchMissingAt: string | undefined
): WorkDevelopment => {
  const missing = {
    ...previous,
    branchesDeleted: true,
    branchAbsenceVerified: true,
    branchMissingAt,
  };
  const baseline = previous.pulls.find(
    ({ id }) => id === previous.selectedPullId
  );
  if (
    selected === "transient" &&
    baseline?.state === "merged" &&
    !previous.attention
  ) {
    return missing;
  }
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
  if (!(baseline && branchMissingAt)) {
    return invalidated;
  }
  const mergeOrder =
    selected !== "transient" &&
    selected?.state === "merged" &&
    selected.mergedAt &&
    sameTarget(baseline, selected)
      ? timestampSeconds(selected.mergedAt) - timestampSeconds(branchMissingAt)
      : 0;
  if (mergeOrder > 0) {
    return invalidated;
  }
  if (!(mergeOrder < 0 && selected && selected !== "transient")) {
    return {
      ...missing,
      attention: "target",
      branchMergeStatus: "unverified",
    };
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
  recordedDeletionAt?: Date
): WorkDevelopment => {
  if (current.branchesDeleted) {
    const missingAt = firstMissingAt(
      previous.branchMissingAt,
      current.branchMissingAt,
      recordedDeletionAt?.toISOString()
    );
    return projectMissingBranch(previous, selected, missingAt);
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
  if (
    !(selected && selected !== "transient" && sameTarget(baseline, selected))
  ) {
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
