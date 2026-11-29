import type { Shipment } from "@avazal/schema/assistant/shipment";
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
  readonly branchCreationId?: number;
  readonly descendant?: boolean;
  readonly linkedAt: Date;
  readonly selectedDescendant?: boolean;
}

const seconds = (milliseconds: number) => Math.floor(milliseconds / 1000);
const createdAt = (pull: WorkPull) => seconds(Date.parse(pull.createdAt ?? ""));

const possibleReplacement = (
  generation: BranchGeneration | undefined,
  before = Number.POSITIVE_INFINITY,
  ties = false
) => {
  if (!generation?.branchCreatedAt) {
    return false;
  }
  const creation = seconds(generation.branchCreatedAt.getTime());
  const linked = seconds(generation.linkedAt.getTime());
  return (
    (creation > linked || (ties && creation === linked)) && creation <= before
  );
};

const selectWaitingBranch = (
  previous: WorkDevelopment,
  current: Exclude<Observation, "unavailable">,
  generation?: BranchGeneration
): WorkDevelopment => {
  const eligible =
    generation?.descendant === true && !possibleReplacement(generation)
      ? current.pulls.filter(
          (pull) =>
            pull.state === "open" &&
            createdAt(pull) >= seconds(generation.linkedAt.getTime())
        )
      : [];
  const selected = eligible.length === 1 ? (eligible[0]?.id ?? null) : null;
  return {
    ...current,
    linkedHeadSha: previous.linkedHeadSha,
    linkedCreationId: previous.linkedCreationId,
    version: previous.version,
    selectedPullId: selected,
    automaticallySelected: selected === null ? undefined : true,
  };
};

const disputesAutomaticSelection = (
  previous: WorkDevelopment,
  baseline: WorkPull | undefined,
  exact: WorkPull | undefined,
  generation: BranchGeneration | undefined,
  absence: boolean
) =>
  previous.automaticallySelected &&
  baseline &&
  ((exact && generation?.selectedDescendant !== true) ||
    ((previous.linkedCreationId === undefined ||
      generation?.branchCreationId !== previous.linkedCreationId) &&
      possibleReplacement(generation, createdAt(baseline), absence)));

const chooseDisputedPull = (
  observed: WorkDevelopment,
  current: Observation,
  selected: SelectedPull
): WorkDevelopment => ({
  ...observed,
  selectedPullId: null,
  automaticallySelected: undefined,
  selectionDisputed: true,
  attention:
    current === "unavailable" || selected === "unavailable"
      ? "grant"
      : undefined,
  pulls: current === "unavailable" ? observed.pulls : current.pulls,
});

export const mergedShipment = (
  previous: WorkDevelopment | null,
  projection: WorkDevelopment,
  now: Date
): Shipment | undefined => {
  const pull = projection.pulls.find(
    ({ id }) => id === projection.selectedPullId
  );
  if (
    pull?.state !== "merged" ||
    previous?.pulls.some(
      ({ id, state }) => id === pull.id && state === "merged"
    )
  ) {
    return;
  }
  const identity = githubDevelopmentIdentity(pull.url);
  return {
    _tag: "PullMerged",
    repo:
      identity?.kind === "pull"
        ? `${identity.owner}/${identity.repo}`
        : projection.repository,
    number: pull.number,
    url: pull.url,
    mergedAt: new Date(pull.mergedAt ?? now),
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
  if (
    previous.selectionDisputed ||
    disputesAutomaticSelection(previous, baseline, exact, generation, absence)
  ) {
    return chooseDisputedPull(observed, current, selected);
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
    linkedHeadSha: previous.linkedHeadSha,
    linkedCreationId: previous.linkedCreationId,
    automaticallySelected: previous.automaticallySelected,
    pulls: [exact, ...pulls],
    selectedPullId: exact.id,
    version: previous.version,
  };
};
