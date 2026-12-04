import { proposal, repoOf, str, viaKey } from "./joins";
import type { LinkRel } from "./link";
import type { LinkInput } from "./link-input";
import { branchKey } from "./mention-patterns";
import { branchSlot, type OrgIndex } from "./org-index";
import type { Pending } from "./pending";
import { emptyFindings } from "./proposal";

const genericBranches = new Set(["main", "master", "develop", "trunk", "dev"]);
const githubPull =
  /^https?:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/pull\/(\d+)/u;

const BRANCH_WINDOW_MS = 7 * 86_400_000;

const liveOwners = (index: OrgIndex, slot: string, at: number) =>
  [...(index.branchOwners.get(slot) ?? [])].filter((owner) => {
    const info = index.subjects.get(owner);
    return (
      info !== undefined &&
      info.first <= at &&
      info.last >= at - BRANCH_WINDOW_MS &&
      (info.terminalAt === undefined || info.terminalAt >= at)
    );
  });

export const branchJoin = (
  index: OrgIndex,
  pending: Pending,
  input: LinkInput,
  rel: LinkRel,
  repo: string | undefined
) => {
  const branch = str(input.data?.branch);
  if (!branch || genericBranches.has(branch.toLowerCase())) {
    return emptyFindings();
  }
  const slot = branchSlot(repo, branch);
  const at = Date.parse(input.occurredAt);
  const owners = liveOwners(index, slot, at);
  if (owners.length > 1) {
    return emptyFindings();
  }
  return viaKey(pending, slot, owners, (to) => {
    const opened = index.subjects.get(to)?.first;
    return opened === undefined || opened - at <= BRANCH_WINDOW_MS
      ? proposal(input, to, { rel, method: "branch", field: "data.branch" })
      : emptyFindings();
  });
};

const pullUrlTarget = (value: string | undefined) => {
  const match = value ? githubPull.exec(value) : null;
  return match ? `github:${match[1]}/${match[2]}/pull/${match[3]}` : undefined;
};

export const sessionJoins = (
  index: OrgIndex,
  pending: Pending,
  input: LinkInput
) => {
  const prUrl = pullUrlTarget(str(input.data?.prUrl));
  return prUrl
    ? proposal(input, prUrl, {
        rel: "implements",
        method: "session-payload",
        field: "data.prUrl",
      })
    : branchJoin(index, pending, input, "implements", str(input.data?.repo));
};

export const pullJoins = (index: OrgIndex, input: LinkInput) => {
  const headRef = str(input.data?.headRef);
  const repo = repoOf(input.subject);
  if (!(headRef && repo && input.type.endsWith(".opened"))) {
    return emptyFindings();
  }
  index.ownBranch(repo, headRef, input.subject);
  const key = branchKey.exec(headRef)?.[1];
  return key
    ? proposal(input, `linear:${key.toUpperCase()}`, {
        rel: "refs",
        method: "branch-key",
        field: "data.headRef",
      })
    : emptyFindings();
};
