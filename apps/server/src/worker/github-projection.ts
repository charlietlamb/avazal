import type {
  WorkDevelopment,
  WorkPull,
} from "@avazal/schema/tasks/work-development";
import { githubDevelopmentIdentity } from "../routes/github-development-identity";

const sameSelection = (baseline: WorkPull | undefined, selected: WorkPull) =>
  baseline?.id === selected.id &&
  baseline.number === selected.number &&
  baseline.base === selected.base;

type SelectedPull = WorkPull | "unavailable" | "transient" | undefined;
type Observation = Omit<WorkDevelopment, "version"> | "unavailable";

const canonicalArtifact = (
  previous: WorkDevelopment,
  current: Observation,
  selected?: WorkPull
) => {
  if (current !== "unavailable") {
    return { repository: current.repository, url: current.url };
  }
  const identity = selected && githubDevelopmentIdentity(selected.url);
  if (identity?.kind !== "pull") {
    return { repository: previous.repository, url: previous.url };
  }
  const repository = `${identity.owner}/${identity.repo}`;
  const branch = previous.branch.split("/").map(encodeURIComponent).join("/");
  return {
    repository,
    url:
      previous.kind === "branch"
        ? `https://github.com/${repository}/tree/${branch}`
        : (selected?.url ?? previous.url),
  };
};

interface BranchGeneration {
  readonly branchCreatedAt?: Date;
  readonly linkedAt: Date;
}

const seconds = (milliseconds: number) => Math.floor(milliseconds / 1000);
const createdAt = (pull: WorkPull) => seconds(Date.parse(pull.createdAt ?? ""));

const possibleReplacement = (
  generation: BranchGeneration | undefined,
  before = Number.POSITIVE_INFINITY
) => {
  if (!generation?.branchCreatedAt) {
    return false;
  }
  const creation = seconds(generation.branchCreatedAt.getTime());
  return (
    creation > seconds(generation.linkedAt.getTime()) && creation <= before
  );
};

const selectWaitingBranch = (
  previous: WorkDevelopment,
  current: Exclude<Observation, "unavailable">,
  generation?: BranchGeneration
): WorkDevelopment => {
  const eligible =
    generation && !possibleReplacement(generation)
      ? current.pulls.filter(
          (pull) =>
            pull.state === "open" &&
            createdAt(pull) >= seconds(generation.linkedAt.getTime())
        )
      : [];
  const selected = eligible.length === 1 ? (eligible[0]?.id ?? null) : null;
  return {
    ...current,
    version: previous.version,
    selectedPullId: selected,
    automaticallySelected: selected === null ? undefined : true,
  };
};

export const reconcileGithubProjection = (
  previous: WorkDevelopment,
  current: Observation,
  selected: SelectedPull,
  recordedDeletionAt?: Date,
  generation?: BranchGeneration
): WorkDevelopment => {
  if (selected === "transient") {
    return previous;
  }
  const branch = current === "unavailable" ? previous : current;
  const absence =
    previous.branchAbsenceVerified ||
    branch.branchesDeleted ||
    recordedDeletionAt !== undefined;
  const baseline = previous.pulls.find(
    ({ id }) => id === previous.selectedPullId
  );
  const exact =
    selected && selected !== "unavailable" && sameSelection(baseline, selected)
      ? selected
      : undefined;
  const observed = {
    ...previous,
    ...canonicalArtifact(previous, current, exact),
    branchesDeleted: branch.branchesDeleted,
    ...(absence ? { branchAbsenceVerified: true } : {}),
  };
  const disputedSelection =
    previous.automaticallySelected &&
    baseline &&
    possibleReplacement(generation, createdAt(baseline));
  if (disputedSelection) {
    if (!absence) {
      return observed;
    }
    return {
      ...observed,
      selectedPullId: null,
      automaticallySelected: undefined,
      attention: "identity",
    };
  }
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
    return current.kind === "branch"
      ? selectWaitingBranch(previous, current, generation)
      : { ...current, version: previous.version };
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
    automaticallySelected: previous.automaticallySelected,
    pulls: [exact, ...pulls],
    selectedPullId: exact.id,
    version: previous.version,
  };
};
