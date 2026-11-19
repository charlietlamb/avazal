import type {
  WorkDevelopment,
  WorkPull,
} from "@avazal/schema/tasks/work-development";

export const reconcileGithubProjection = (
  previous: WorkDevelopment,
  current: Omit<WorkDevelopment, "version">,
  selected: WorkPull | undefined
): WorkDevelopment => {
  if (previous.branchesDeleted && previous.branchAbsenceVerified) {
    return previous.attention === "grant"
      ? { ...previous, attention: undefined }
      : previous;
  }
  if (!previous.selectedPullId) {
    const selectedPullId = current.selectedPullId;
    return { ...current, selectedPullId, version: previous.version };
  }
  const baseline = previous.pulls.find(
    ({ id }) => id === previous.selectedPullId
  );
  if (
    !(baseline && selected) ||
    selected.id !== baseline.id ||
    selected.base !== baseline.base ||
    selected.head !== baseline.head ||
    selected.headRepositoryId !== baseline.headRepositoryId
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
