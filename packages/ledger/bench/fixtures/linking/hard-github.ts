import { hex } from "./hard-sample";
import type { Writer } from "./hard-writer";

export interface Pull {
  readonly number: number;
  readonly repo: string;
}

export const pullSubject = ({ repo, number }: Pull) =>
  `github:${repo}/pull/${number}`;

export const pullUrl = ({ repo, number }: Pull) =>
  `https://github.com/${repo}/pull/${number}`;

export interface PullChange {
  readonly actor: string;
  readonly at: number;
  readonly pull: Pull;
  readonly title: string;
}

export const openPull = (
  write: Writer,
  change: PullChange & { body: string; headRef: string }
) =>
  write("pr-opened", "github", change.at, {
    type: "github.pull_request.opened",
    subject: pullSubject(change.pull),
    url: pullUrl(change.pull),
    actor: change.actor,
    title: change.title,
    text: change.body,
    data: {
      number: change.pull.number,
      repo: change.pull.repo,
      headRef: change.headRef,
      baseRef: "main",
    },
  });

export const mergePull = (write: Writer, change: PullChange) =>
  write("pr-merged", "github", change.at, {
    type: "github.pull_request.merged",
    subject: pullSubject(change.pull),
    url: pullUrl(change.pull),
    actor: change.actor,
    title: `Merged #${change.pull.number}: ${change.title}`,
    data: {
      number: change.pull.number,
      repo: change.pull.repo,
      mergeCommitSha: hex(pullSubject(change.pull), 40),
    },
  });

export interface Commit {
  readonly actor: string;
  readonly at: number;
  readonly authorEmail: string;
  readonly authorName: string;
  readonly branch: string;
  readonly repo: string;
  readonly title: string;
}

export const pushCommit = (write: Writer, commit: Commit) => {
  const sha = hex(`${commit.repo}-${commit.branch}-${commit.at}`, 40);
  return write("commit", "github", commit.at, {
    type: "github.commit.pushed",
    subject: `github:${commit.repo}/commit/${sha}`,
    actor: commit.actor,
    title: commit.title,
    data: {
      sha,
      branch: commit.branch,
      authorName: commit.authorName,
      authorEmail: commit.authorEmail,
    },
  });
};
