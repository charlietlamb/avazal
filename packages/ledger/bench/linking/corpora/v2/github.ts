import { createHash } from "node:crypto";
import { findMentions } from "../../../../src/links/mentions";
import {
  type FixtureEvent,
  fixtureEvent,
} from "../../../fixtures/fixture-event";
import {
  commitSubject,
  githubActor,
  org,
  prSubject,
  pullRequestEvents,
  REPO,
} from "../avazal/events";
import { loadSnapshot } from "../avazal/snapshot";
import type {
  SnapshotCommit,
  SnapshotPullRequest,
} from "../avazal/snapshot-schema";
import { stripReferences } from "../avazal/strip";
import { type DeployRun, loadDeploys } from "./deploys";
import { type GoldEdge, type Label, verdictOf } from "./label";
import { requireOpen } from "./held";
import { type Stratum, type V2Split, windowOf } from "./spec";

export interface Trail {
  readonly commits: readonly SnapshotCommit[];
  readonly deploys: readonly DeployRun[];
  readonly id: string;
  readonly pr: SnapshotPullRequest;
}

const TEXT_LIMIT = 2000;
const pullPrefix = `github:${REPO}/pull/`;

export const trailId = (number: number) => `v2-trail-${number}`;
export const hashRank = (key: string) =>
  createHash("sha256").update(key).digest("hex");

export const idBearing = (text: string) =>
  findMentions([["text", text]], false).length > 0;

const mentionedPulls = (text: string) => [
  ...new Set(
    findMentions([["text", text]], false).flatMap(({ target }) => {
      if (typeof target === "number") {
        return [prSubject(target)];
      }
      return target.startsWith(pullPrefix) ? [target] : [];
    })
  ),
];

export const trailsOf = (split: V2Split): Trail[] => {
  requireOpen(split);
  const { pullRequests } = loadSnapshot();
  const owner = new Map<string, number>();
  for (const { number, commits } of pullRequests) {
    for (const { sha } of commits) {
      owner.set(sha, Math.min(owner.get(sha) ?? number, number));
    }
  }
  const deploys = Map.groupBy(loadDeploys(), ({ head_sha }) => head_sha);
  return pullRequests.flatMap((pr) => {
    const commits = pr.commits.filter(
      ({ sha }) => owner.get(sha) === pr.number
    );
    const shipped = pr.mergeCommit ? (deploys.get(pr.mergeCommit) ?? []) : [];
    const times = [
      pr.createdAt,
      pr.mergedAt ?? pr.closedAt ?? pr.createdAt,
      ...commits.map(({ authoredDate }) => authoredDate),
      ...pr.comments.map(({ createdAt }) => createdAt),
      ...shipped.map(({ created_at }) => created_at),
    ];
    return times.every((time) => windowOf(time) === split)
      ? [{ id: trailId(pr.number), pr, commits, deploys: shipped }]
      : [];
  });
};

const at = (iso: string) => Date.parse(iso);

const commentEvent = (pr: SnapshotPullRequest, index: number) => {
  const comment = pr.comments[index];
  return (
    comment &&
    org(
      fixtureEvent(
        0,
        "github",
        `pr-${pr.number}-comment-${index}`,
        at(comment.createdAt),
        {
          type: "github.pull_request.commented",
          subject: `${prSubject(pr.number)}/comments/${index}`,
          actor: githubActor(comment.author),
          title: `Comment on #${pr.number}: ${pr.title}`.slice(0, 300),
          text: comment.body.slice(0, TEXT_LIMIT),
          url: `https://github.com/${REPO}/pull/${pr.number}#comment-${index}`,
          data: { number: pr.number, repo: REPO },
        }
      )
    )
  );
};

const deployEvent = (run: DeployRun) =>
  org(
    fixtureEvent(0, "github", `deploy-${run.id}`, at(run.created_at), {
      type: `github.deployment.${run.conclusion ?? "pending"}`,
      subject: `github:${REPO}/deployments/${run.id}`,
      actor: githubActor(run.actor),
      title: `${run.workflow} · ${run.display_title}`.slice(0, 300),
      url: `https://github.com/${REPO}/actions/runs/${run.id}`,
      data: {
        sha: run.head_sha,
        environment: run.workflow,
        state: run.conclusion ?? "pending",
      },
    })
  );

export const githubSplit = (split: V2Split) => {
  const trails = trailsOf(split);
  const known = new Set(
    loadSnapshot().pullRequests.map(({ number }) => prSubject(number))
  );
  const opened = new Map(
    trails.map(({ pr }) => [prSubject(pr.number), at(pr.createdAt)])
  );
  const byNumber = new Map(trails.map(({ pr }) => [pr.number, pr]));
  const events: FixtureEvent[] = [];
  const labels: Label[] = [];

  const label = (
    focal: string,
    time: number,
    stratum: Stratum,
    cluster: string,
    own: readonly GoldEdge[],
    text: string,
    self: string
  ) => {
    const mentioned = mentionedPulls(text).filter(
      (subject) =>
        subject !== self &&
        known.has(subject) &&
        !own.some(({ to }) => to === subject)
    );
    const visible = (subject: string) => (opened.get(subject) ?? time) < time;
    if (!mentioned.every(visible)) {
      return;
    }
    const links = [
      ...own,
      ...mentioned.map((to) => ({ to, rel: "refs" as const })),
    ];
    labels.push({
      focal,
      stratum,
      cluster,
      verdict: verdictOf(links),
      links,
      source: "structural",
      confidence: 1,
      status: "gold",
    });
  };

  for (const trail of trails) {
    const { pr, commits, deploys } = trail;
    const self = prSubject(pr.number);
    const text = `${pr.title}\n${pr.body}`;
    const targets = mentionedPulls(text).flatMap((subject) => {
      const number = Number(subject.slice(pullPrefix.length));
      return byNumber.get(number) ?? [];
    });
    const stripped =
      targets.length > 0 &&
      Number.parseInt(hashRank(self).slice(0, 2), 16) % 2 === 0;
    const shown = stripped
      ? {
          ...pr,
          title: stripReferences(pr.title, targets),
          body: stripReferences(pr.body, targets),
        }
      : pr;
    events.push(...pullRequestEvents(shown, commits));
    const openedAt = at(pr.createdAt);
    const earlier = commits.filter(
      ({ authoredDate }) => at(authoredDate) <= openedAt
    );
    label(
      `pr-${pr.number}-opened`,
      openedAt,
      idBearing(`${shown.title}\n${shown.body}`) ? "pr-id" : "pr-free",
      trail.id,
      earlier.map(({ sha }) => ({ to: commitSubject(sha), rel: "contains" })),
      text,
      self
    );
    for (const commit of commits) {
      const time = at(commit.authoredDate);
      label(
        `commit-${commit.sha}`,
        time,
        "commit",
        trail.id,
        openedAt < time ? [{ to: self, rel: "child_of" }] : [],
        commit.message.split("\n")[0] ?? "",
        self
      );
    }
    pr.comments.forEach((comment, index) => {
      const event = commentEvent(pr, index);
      if (event) {
        events.push(event);
        label(
          event.input.idempotencyKey,
          at(comment.createdAt),
          "comment-review",
          trail.id,
          [{ to: self, rel: "child_of" }],
          comment.body,
          self
        );
      }
    });
    for (const run of deploys) {
      events.push(deployEvent(run));
      const shipped =
        pr.mergedAt !== null && at(pr.mergedAt) < at(run.created_at);
      label(
        `deploy-${run.id}`,
        at(run.created_at),
        "deploy",
        trail.id,
        shipped ? [{ to: self, rel: "ships" }] : [],
        run.display_title,
        self
      );
    }
  }
  return { trails, events, labels };
};
