import type { LinkMethod, LinkRel } from "./link";
import type { LinkInput } from "./link-input";
import { branchKey } from "./mention-patterns";
import { branchSlot, type OrgIndex } from "./org-index";
import type { Pending } from "./pending";
import { emptyFindings, type Findings } from "./proposal";

const genericBranches = new Set(["main", "master", "develop", "trunk", "dev"]);
const childTypes = /\.(?:replied|reviewed|commented)$/u;
const githubPull =
  /^https?:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/pull\/(\d+)/u;
const githubRepo = /^github:([^/]+\/[^/]+)\//u;

const str = (value: unknown) =>
  typeof value === "string" && value.length > 0 ? value : undefined;

const repoOf = (subject: string) => githubRepo.exec(subject)?.[1];

interface Join {
  readonly field: string;
  readonly method: LinkMethod;
  readonly rel: LinkRel;
}

const proposal = (input: LinkInput, to: string, join: Join): Findings => {
  const found = emptyFindings();
  if (to !== input.subject) {
    found.proposals.push({
      from: input.id,
      fromSubject: input.subject,
      to,
      rel: join.rel,
      method: join.method,
      evidence: { eventId: input.id, field: join.field },
    });
  }
  return found;
};

const merge = (parts: readonly Findings[]) => {
  const found = emptyFindings();
  for (const part of parts) {
    found.proposals.push(...part.proposals);
    found.requests.push(...part.requests);
  }
  return found;
};

export const slackRoot = (input: LinkInput) => {
  const threadTs = str(input.data?.threadTs);
  const ts = str(input.data?.ts);
  if (!(input.subject.startsWith("slack:") && threadTs && ts)) {
    return input.subject;
  }
  return input.subject.endsWith(ts)
    ? `${input.subject.slice(0, -ts.length)}${threadTs}`
    : input.subject;
};

const parentPath = (input: LinkInput) => {
  if (!childTypes.test(input.type)) {
    return;
  }
  const parts = input.subject.split("/");
  return parts.length > 3 ? parts.slice(0, -2).join("/") : undefined;
};

export const threadRootOf = (input: LinkInput) => {
  const root = slackRoot(input);
  return root === input.subject && input.subject.startsWith("slack:")
    ? (parentPath(input) ?? root)
    : root;
};

const viaKey = (
  pending: Pending,
  key: string,
  owners: readonly string[],
  emit: (target: string) => Findings
) => {
  if (owners.length > 0) {
    return merge(owners.map(emit));
  }
  pending.wait(key, emit);
  return emptyFindings();
};

const shaRel = (type: string): Join["rel"] => {
  if (type.endsWith(".merged")) {
    return "contains";
  }
  return type.includes("deploy") ? "ships" : "refs";
};

const shaJoins = (index: OrgIndex, pending: Pending, input: LinkInput) => {
  const sha = str(input.data?.sha) ?? str(input.data?.mergeCommitSha);
  if (!sha || input.subject.endsWith(`/commit/${sha}`)) {
    return emptyFindings();
  }
  const join: Join = {
    rel: shaRel(input.type),
    method: "sha",
    field: "data.sha",
  };
  const owners = [...(index.shaOwners.get(sha.toLowerCase()) ?? [])].filter(
    (owner) => (join.rel === "contains" ? owner.includes("/commit/") : true)
  );
  return viaKey(pending, `sha:${sha.toLowerCase()}`, owners, (to) =>
    proposal(input, to, join)
  );
};

const branchJoin = (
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
  const owners = liveOwners(index, slot, Date.parse(input.occurredAt));
  if (owners.length > 1) {
    return emptyFindings();
  }
  return viaKey(pending, slot, owners, (to) =>
    proposal(input, to, { rel, method: "branch", field: "data.branch" })
  );
};

const STALE_BRANCH_MS = 7 * 86_400_000;

const liveOwners = (index: OrgIndex, slot: string, at: number) =>
  [...(index.branchOwners.get(slot) ?? [])].filter((owner) => {
    const info = index.subjects.get(owner);
    return (
      info !== undefined &&
      info.first <= at &&
      info.last >= at - STALE_BRANCH_MS &&
      (info.terminalAt === undefined || info.terminalAt >= at)
    );
  });

const pullUrlTarget = (value: string | undefined) => {
  const match = value ? githubPull.exec(value) : null;
  return match ? `github:${match[1]}/${match[2]}/pull/${match[3]}` : undefined;
};

const sessionJoins = (index: OrgIndex, pending: Pending, input: LinkInput) => {
  const prUrl = pullUrlTarget(str(input.data?.prUrl));
  return prUrl
    ? proposal(input, prUrl, {
        rel: "implements",
        method: "session-payload",
        field: "data.prUrl",
      })
    : branchJoin(index, pending, input, "implements", str(input.data?.repo));
};

const pullJoins = (index: OrgIndex, input: LinkInput) => {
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

export const structural = (
  index: OrgIndex,
  pending: Pending,
  input: LinkInput
): Findings => {
  const parts: Findings[] = [];
  const root = slackRoot(input);
  if (root !== input.subject) {
    parts.push(
      proposal(input, root, {
        rel: "reply_to",
        method: "thread",
        field: "data.threadTs",
      })
    );
  }
  const parent = parentPath(input);
  if (parent) {
    parts.push(
      proposal(input, parent, {
        rel: "child_of",
        method: "subject-path",
        field: "subject",
      })
    );
  }
  if (input.subject.includes("/commit/")) {
    const sha = str(input.data?.sha);
    if (sha) {
      index.ownSha(sha, input.subject);
    }
    parts.push(
      branchJoin(index, pending, input, "child_of", repoOf(input.subject))
    );
  } else if (input.subject.startsWith("agent:")) {
    parts.push(sessionJoins(index, pending, input));
  } else if (input.subject.includes("/pull/")) {
    parts.push(pullJoins(index, input));
  }
  parts.push(shaJoins(index, pending, input));
  return merge(parts);
};

export const ownedKeys = (index: OrgIndex, input: LinkInput) => {
  const keys: string[] = [];
  const headRef = str(input.data?.headRef);
  const repo = repoOf(input.subject);
  if (headRef && repo && input.type.endsWith(".opened")) {
    keys.push(branchSlot(repo, headRef), branchSlot(undefined, headRef));
  }
  const sha = str(input.data?.sha) ?? str(input.data?.mergeCommitSha);
  if (sha && input.subject.includes("/commit/")) {
    keys.push(`sha:${sha.toLowerCase()}`);
  }
  if (sha && input.type.endsWith(".merged")) {
    index.ownSha(sha, input.subject);
    keys.push(`sha:${sha.toLowerCase()}`);
  }
  return keys;
};
