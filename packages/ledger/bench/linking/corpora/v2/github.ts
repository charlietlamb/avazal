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
import { requireOpen } from "./held";
import {
  loadEditedReviews,
  loadHistory,
  type PrHistory,
  titleAt,
} from "./history";
import { type GoldEdge, type Label, verdictOf } from "./label";
import { loadReviews, type ReviewComment } from "./reviews";
import { type Stratum, type V2Split, windowOf } from "./spec";

export interface PushedCommit extends SnapshotCommit {
  readonly pushedAt: string;
  readonly ref: string;
}

export interface Trail {
  readonly commits: readonly PushedCommit[];
  readonly deploys: readonly DeployRun[];
  readonly history: PrHistory;
  readonly id: string;
  readonly pr: SnapshotPullRequest;
  readonly reviews: readonly ReviewComment[];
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
  const edited = loadEditedReviews();
  const reviews = Map.groupBy(
    loadReviews().filter(
      ({ id, created_at }) => windowOf(created_at) === split && !edited.has(id)
    ),
    ({ pr }) => pr
  );
  const histories = loadHistory();
  return pullRequests.flatMap((pr) => {
    const history = histories.get(pr.number);
    if (!history) {
      throw new Error(`v2: no as-of history for PR ${pr.number}`);
    }
    const pushed = new Map(history.pushes.map((push) => [push.sha, push]));
    const commits = pr.commits.flatMap((commit) => {
      const push = pushed.get(commit.sha);
      return owner.get(commit.sha) === pr.number && push
        ? [{ ...commit, pushedAt: push.at, ref: push.ref }]
        : [];
    });
    const shipped = pr.mergeCommit ? (deploys.get(pr.mergeCommit) ?? []) : [];
    const times = [
      pr.createdAt,
      pr.mergedAt ?? pr.closedAt ?? pr.createdAt,
      ...commits.map(({ pushedAt }) => pushedAt),
      ...pr.comments.map(({ createdAt }) => createdAt),
      ...shipped.map(({ created_at }) => created_at),
    ];
    return times.every((time) => windowOf(time) === split)
      ? [
          {
            id: trailId(pr.number),
            pr,
            history,
            commits,
            deploys: shipped,
            reviews: reviews.get(pr.number) ?? [],
          },
        ]
      : [];
  });
};

const at = (iso: string) => Date.parse(iso);

export const originalComment = (
  { comments }: PrHistory,
  { createdAt, body }: { readonly createdAt: string; readonly body: string }
) => {
  const edited = comments.find((comment) => comment.createdAt === createdAt);
  return edited ? edited.body : body;
};

const commentEvent = (
  pr: SnapshotPullRequest,
  history: PrHistory,
  index: number,
  body: string
) => {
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
          title:
            `Comment on #${pr.number}: ${titleAt(history, pr.title, at(comment.createdAt))}`.slice(
              0,
              300
            ),
          text: body.slice(0, TEXT_LIMIT),
          url: `https://github.com/${REPO}/pull/${pr.number}#comment-${index}`,
          data: { number: pr.number, repo: REPO },
        }
      )
    )
  );
};

const commitEvent = (commit: PushedCommit) =>
  org(
    fixtureEvent(0, "github", `commit-${commit.sha}`, at(commit.pushedAt), {
      type: "github.commit.pushed",
      subject: commitSubject(commit.sha),
      actor: `git:author:${commit.authorLogin ?? commit.authorName.replace(/\s+/gu, "-")}`,
      title: (commit.message.split("\n")[0] ?? "").slice(0, 300),
      url: `https://github.com/${REPO}/commit/${commit.sha}`,
      data: {
        sha: commit.sha,
        branch: commit.ref,
        authorName: commit.authorName,
      },
    })
  );

const withoutLaterState = (event: FixtureEvent): FixtureEvent => {
  if (event.input.type !== "github.pull_request.opened") {
    return event;
  }
  const { files: _files, commits: _commits, ...data } = event.input.data ?? {};
  return { ...event, input: { ...event.input, data } };
};

const reviewEvent = (
  pr: SnapshotPullRequest,
  history: PrHistory,
  review: ReviewComment
) =>
  org(
    fixtureEvent(
      0,
      "github",
      `pr-${pr.number}-review-${review.id}`,
      at(review.created_at),
      {
        type: "github.pull_request.commented",
        subject: `${prSubject(pr.number)}/review-comments/${review.id}`,
        actor: githubActor(review.author),
        title:
          `Review on #${pr.number}${review.path ? ` ${review.path}` : ""}: ${titleAt(history, pr.title, at(review.created_at))}`.slice(
            0,
            300
          ),
        text: review.body.slice(0, TEXT_LIMIT),
        url: `https://github.com/${REPO}/pull/${pr.number}#discussion_r${review.id}`,
        data: { number: pr.number, repo: REPO },
      }
    )
  );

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

const asOpened = (
  { pr: final, history }: Trail,
  byNumber: ReadonlyMap<number, Trail["pr"]>
) => {
  const pr = {
    ...final,
    title: titleAt(history, final.title, at(final.createdAt)),
    body: history.body === undefined ? final.body : (history.body ?? ""),
    baseRef: history.openingBase ?? final.baseRef,
  };
  const targets = mentionedPulls(`${pr.title}\n${pr.body}`).flatMap(
    (subject) => byNumber.get(Number(subject.slice(pullPrefix.length))) ?? []
  );
  const stripped =
    targets.length > 0 &&
    Number.parseInt(hashRank(prSubject(pr.number)).slice(0, 2), 16) % 2 === 0;
  const shown = stripped
    ? {
        ...pr,
        title: stripReferences(pr.title, targets),
        body: stripReferences(pr.body, targets),
      }
    : pr;
  return { pr, shown };
};

const hindsightGuard = () => {
  const created = loadSnapshot().pullRequests.map(({ number, createdAt }) => ({
    number,
    time: at(createdAt),
  }));
  return (text: string, time: number) => {
    const latest = Math.max(
      0,
      ...created.filter((pr) => pr.time < time).map(({ number }) => number)
    );
    return mentionedPulls(text).some(
      (subject) => Number(subject.slice(pullPrefix.length)) > latest
    );
  };
};

const structuralLabeller =
  (
    known: ReadonlySet<string>,
    opened: ReadonlyMap<string, number>,
    hindsight: (text: string, time: number) => boolean,
    labels: Label[]
  ) =>
  (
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
    if (!mentioned.every(visible) || hindsight(text, time)) {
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

const discussion = (
  { pr, history, reviews }: Trail,
  hindsight: (text: string, time: number) => boolean
) => [
  ...pr.comments.flatMap((comment, index) => {
    const body = originalComment(history, comment);
    const time = at(comment.createdAt);
    const event =
      body === null || hindsight(body, time)
        ? undefined
        : commentEvent(pr, history, index, body);
    return event && body !== null ? [{ event, time, body }] : [];
  }),
  ...reviews
    .filter(({ body, created_at }) => !hindsight(body, at(created_at)))
    .map((review) => ({
      event: reviewEvent(pr, history, review),
      time: at(review.created_at),
      body: review.body,
    })),
];

interface TrailContext {
  readonly byNumber: ReadonlyMap<number, Trail["pr"]>;
  readonly events: FixtureEvent[];
  readonly hindsight: (text: string, time: number) => boolean;
  readonly label: ReturnType<typeof structuralLabeller>;
  readonly opened: ReadonlyMap<string, number>;
  readonly stackedOn: ReadonlyMap<string, string>;
}

const addTrail = (
  trail: Trail,
  { byNumber, stackedOn, opened, hindsight, label, events }: TrailContext
) => {
  const { pr: final, history, commits, deploys } = trail;
  const self = prSubject(final.number);
  const openedAt = at(final.createdAt);
  const { pr, shown } = asOpened(trail, byNumber);
  events.push(
    ...pullRequestEvents(shown, []).map(withoutLaterState),
    ...commits.map(commitEvent)
  );
  const earlier = commits.filter(({ pushedAt }) => at(pushedAt) <= openedAt);
  const base = stackedOn.get(pr.baseRef);
  const shownText = `${shown.title}\n${shown.body}`;
  if (history.body !== null) {
    label(
      `pr-${pr.number}-opened`,
      openedAt,
      idBearing(shownText) ? "pr-id" : "pr-free",
      trail.id,
      [
        ...earlier.map(({ sha }) => ({
          to: commitSubject(sha),
          rel: "contains" as const,
        })),
        ...(base && base !== self && (opened.get(base) ?? openedAt) < openedAt
          ? [{ to: base, rel: "refs" as const }]
          : []),
      ],
      shownText,
      self
    );
  }
  for (const commit of commits) {
    const time = at(commit.pushedAt);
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
  for (const { event, time, body } of discussion(trail, hindsight)) {
    events.push(event);
    label(
      event.input.idempotencyKey,
      time,
      "comment-review",
      trail.id,
      [{ to: self, rel: "child_of" }],
      body,
      self
    );
  }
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
};

export const githubSplit = (split: V2Split) => {
  const trails = trailsOf(split);
  const known = new Set(
    loadSnapshot().pullRequests.map(({ number }) => prSubject(number))
  );
  const opened = new Map(
    trails.map(({ pr }) => [prSubject(pr.number), at(pr.createdAt)])
  );
  const byNumber = new Map(trails.map(({ pr }) => [pr.number, pr]));
  const stackedOn = new Map(
    trails.map(({ pr }) => [pr.headRef, prSubject(pr.number)])
  );
  const hindsight = hindsightGuard();
  const events: FixtureEvent[] = [];
  const labels: Label[] = [];
  const label = structuralLabeller(known, opened, hindsight, labels);

  const context = { byNumber, stackedOn, opened, hindsight, label, events };
  for (const trail of trails) {
    addTrail(trail, context);
  }
  return { trails, events, labels };
};
