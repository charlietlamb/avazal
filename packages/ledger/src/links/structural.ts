import { branchJoin, pullJoins, sessionJoins } from "./branches";
import { type Join, mergeAll, proposal, repoOf, str, viaKey } from "./joins";
import type { LinkInput } from "./link-input";
import { branchSlot, type OrgIndex } from "./org-index";
import type { Pending } from "./pending";
import { emptyFindings, type Findings } from "./proposal";

const childTypes = /\.(?:replied|reviewed|commented)$/u;

const slackRoot = (input: LinkInput) => {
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

const subjectJoins = (index: OrgIndex, pending: Pending, input: LinkInput) => {
  if (input.subject.includes("/commit/")) {
    const sha = str(input.data?.sha);
    if (sha) {
      index.ownSha(sha, input.subject);
    }
    return branchJoin(index, pending, input, "child_of", repoOf(input.subject));
  }
  if (input.subject.startsWith("agent:")) {
    return sessionJoins(index, pending, input);
  }
  return input.subject.includes("/pull/")
    ? pullJoins(index, input)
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
  parts.push(subjectJoins(index, pending, input));
  parts.push(shaJoins(index, pending, input));
  return mergeAll(parts);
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
