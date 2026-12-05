import { Glob } from "bun";
import { Schema } from "effect";
import { createRedactor } from "../redact";
import {
  IssuePage,
  PullRequestPage,
  type RawComment,
  type RawIssue,
  type RawPullRequest,
} from "./raw-schema";
import type { Snapshot, SnapshotCrossRef } from "./snapshot-schema";

const BODY_LIMIT = 2500;
const MESSAGE_LIMIT = 300;
const mentionsNumber = /#\d+|\/(?:pull|issues)\/\d+/u;

const [rawDir, outPath] = Bun.argv.slice(2);
if (!(rawDir && outPath)) {
  throw new Error("usage: bun build-snapshot.ts <raw-dir> <out.json.gz>");
}

const { redact, count } = createRedactor();
const trim = (value: string, limit: number) => redact(value.slice(0, limit));
const comment = ({ author, body, createdAt }: RawComment) => ({
  author: author?.login ?? null,
  body: trim(body, BODY_LIMIT),
  createdAt,
});

const crossRefs = ({ number, timelineItems }: RawPullRequest) =>
  timelineItems.nodes.flatMap((node): SnapshotCrossRef[] => {
    const other = (node.source ?? node.subject)?.number;
    const { createdAt } = node;
    if (!other) {
      return [];
    }
    return node.__typename === "ConnectedEvent"
      ? [{ kind: "connected", from: number, to: other, createdAt }]
      : [{ kind: "cross-reference", from: other, to: number, createdAt }];
  });

const pullRequest = (pr: RawPullRequest) => ({
  number: pr.number,
  title: trim(pr.title, MESSAGE_LIMIT),
  body: trim(pr.body, BODY_LIMIT),
  author: pr.author?.login ?? null,
  authorType: pr.author?.__typename ?? "Ghost",
  createdAt: pr.createdAt,
  mergedAt: pr.mergedAt,
  closedAt: pr.closedAt,
  state: pr.state,
  headRef: pr.headRefName,
  baseRef: pr.baseRefName,
  mergeCommit: pr.mergeCommit?.oid ?? null,
  files: pr.files.nodes.map(({ path }) => path),
  commits: pr.commits.nodes.map(({ commit }) => ({
    sha: commit.oid,
    message: trim(commit.message, MESSAGE_LIMIT),
    authoredDate: commit.authoredDate,
    authorName: redact(commit.author.name),
    authorLogin: commit.author.user?.login ?? null,
  })),
  closing: pr.closingIssuesReferences.nodes.map(({ number }) => number),
  crossRefs: crossRefs(pr),
  comments: pr.comments.nodes
    .filter(({ body }) => mentionsNumber.test(body))
    .map(comment),
});

const issue = (node: RawIssue) => ({
  number: node.number,
  title: trim(node.title, MESSAGE_LIMIT),
  body: trim(node.body, BODY_LIMIT),
  author: node.author?.login ?? null,
  createdAt: node.createdAt,
  closedAt: node.closedAt,
  state: node.state,
  comments: node.comments.nodes.map(comment),
});

const decodePages = Schema.decodeUnknownSync(Schema.Array(PullRequestPage));
const decodeIssues = Schema.decodeUnknownSync(IssuePage);
const pages = decodePages(
  await Promise.all(
    [...new Glob("p*.json").scanSync(rawDir)].map((name) =>
      Bun.file(`${rawDir}/${name}`).json()
    )
  )
);
const issues = decodeIssues(await Bun.file(`${rawDir}/issues.json`).json());

const pullRequests = pages
  .flatMap((page) => page.data.repository.pullRequests.nodes)
  .map(pullRequest)
  .toSorted((a, b) => a.number - b.number);
const snapshot: Snapshot = {
  repo: "charlietlamb/avazal",
  fetchedAt: new Date().toISOString(),
  pullRequests,
  issues: issues.data.repository.issues.nodes.map(issue),
  redactions: count(),
};
await Bun.write(outPath, Bun.gzipSync(JSON.stringify(snapshot)));
console.log(
  `prs=${snapshot.pullRequests.length} issues=${snapshot.issues.length} redactions=${snapshot.redactions}`
);
