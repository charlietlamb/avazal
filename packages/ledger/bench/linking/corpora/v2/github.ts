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
import type { SnapshotPullRequest } from "../avazal/snapshot-schema";
import { type StripTarget, stripReferences } from "../avazal/strip";
import {
  type CompletedRun,
  completedDeploys,
  unfinishedDeploys,
} from "./deploys";
import { requireOpen } from "./held";
import {
  loadEditedReviews,
  loadHistory,
  type PrHistory,
  titleAt,
} from "./history";
import { type GoldEdge, type Label, verdictOf } from "./label";
import { type Membership, memberships, type PushedCommit } from "./membership";
import { loadGraph, loadRefEvents, refModel } from "./refs";
import { loadReviews, type ReviewComment } from "./reviews";
import { type Stratum, type V2Split, windowOf } from "./spec";

export interface Trail {
  readonly commits: readonly PushedCommit[];
  readonly deploys: readonly CompletedRun[];
  readonly history: PrHistory;
  readonly id: string;
  readonly membership: Membership;
  readonly pr: SnapshotPullRequest;
  readonly reviews: readonly ReviewComment[];
}

interface Dropped {
  readonly deploys: number;
  readonly openingContains: number;
  readonly openings: number;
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

const historyOf = (
  histories: ReadonlyMap<number, PrHistory>,
  number: number
) => {
  const history = histories.get(number);
  if (!history) {
    throw new Error(`v2: no as-of history for PR ${number}`);
  }
  return history;
};

export const trailsOf = (
  split: V2Split,
  pullRequests: readonly SnapshotPullRequest[] = loadSnapshot().pullRequests,
  histories: ReadonlyMap<number, PrHistory> = loadHistory()
): Trail[] => {
  requireOpen(split);
  const members = memberships(
    pullRequests.map((pr) => {
      const { openingBase, gaps } = historyOf(histories, pr.number);
      return { ...pr, gaps, openingBase: openingBase ?? pr.baseRef };
    }),
    refModel(loadRefEvents(), loadGraph())
  );
  const deploys = Map.groupBy(completedDeploys(), ({ head_sha }) => head_sha);
  const edited = loadEditedReviews();
  const reviews = Map.groupBy(
    loadReviews().filter(
      ({ id, created_at }) => windowOf(created_at) === split && !edited.has(id)
    ),
    ({ pr }) => pr
  );
  return pullRequests.flatMap((pr) => {
    const history = historyOf(histories, pr.number);
    const membership = members.get(pr.number);
    if (!membership) {
      return [];
    }
    const shipped = pr.mergeCommit ? (deploys.get(pr.mergeCommit) ?? []) : [];
    const times = [
      pr.createdAt,
      pr.mergedAt ?? pr.closedAt ?? pr.createdAt,
      ...membership.commits.map(({ pushedAt }) => pushedAt),
      ...pr.comments.map(({ createdAt }) => createdAt),
      ...shipped.map(({ completed_at }) => completed_at),
    ];
    return times.every((time) => windowOf(time) === split)
      ? [
          {
            id: trailId(pr.number),
            pr,
            history,
            membership,
            commits: membership.commits,
            deploys: shipped,
            reviews: reviews.get(pr.number) ?? [],
          },
        ]
      : [];
  });
};

const at = (iso: string) => Date.parse(iso);

const originalComment = (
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
      actor: `git:author:${commit.authorName.replace(/\s+/gu, "-")}`,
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

const deployEvent = (run: CompletedRun) =>
  org(
    fixtureEvent(0, "github", `deploy-${run.id}`, at(run.completed_at), {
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

const targetAt = (
  { pr, history, commits }: Trail,
  time: number
): StripTarget[] =>
  at(pr.createdAt) < time
    ? [
        {
          number: pr.number,
          headRef: pr.headRef,
          title: titleAt(history, pr.title, time),
          commits: commits.filter(({ pushedAt }) => at(pushedAt) < time),
        },
      ]
    : [];

const asOpened = (
  { pr: final, history }: Trail,
  byNumber: ReadonlyMap<number, Trail>
) => {
  const openedAt = at(final.createdAt);
  const pr = {
    ...final,
    title: titleAt(history, final.title, openedAt),
    body: history.body === undefined ? final.body : (history.body ?? ""),
    baseRef: history.openingBase ?? final.baseRef,
  };
  const targets = mentionedPulls(`${pr.title}\n${pr.body}`).flatMap(
    (subject) => {
      const target = byNumber.get(Number(subject.slice(pullPrefix.length)));
      return target ? targetAt(target, openedAt) : [];
    }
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

const hindsightGuard = (pullRequests: readonly SnapshotPullRequest[]) => {
  const created = pullRequests.map(({ number, createdAt }) => ({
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

export const lifecycleEvents = (
  trail: Trail,
  byNumber: ReadonlyMap<number, Trail>
) => {
  const { pr, shown } = asOpened(trail, byNumber);
  const endedAt = pr.mergedAt ?? pr.closedAt;
  const [opened] = pullRequestEvents(shown, []);
  const [, ended] = endedAt
    ? pullRequestEvents(
        { ...pr, title: titleAt(trail.history, trail.pr.title, at(endedAt)) },
        []
      )
    : [];
  return {
    pr,
    shown,
    events: [opened, ended].flatMap((event) =>
      event ? [withoutLaterState(event)] : []
    ),
  };
};

interface TrailContext {
  readonly byNumber: ReadonlyMap<number, Trail>;
  readonly dropped: {
    deploys: number;
    openingContains: number;
    openings: number;
  };
  readonly events: FixtureEvent[];
  readonly hindsight: (text: string, time: number) => boolean;
  readonly label: ReturnType<typeof structuralLabeller>;
  readonly opened: ReadonlyMap<string, number>;
  readonly pushed: ReadonlySet<string>;
}

const openingEdges = (
  { membership }: Trail,
  self: string,
  openedAt: number,
  { opened, pushed, dropped }: TrailContext
): GoldEdge[] | undefined => {
  if (membership.opening === null) {
    dropped.openings += 1;
    return;
  }
  const contained = membership.opening.filter((sha) => pushed.has(sha));
  dropped.openingContains += membership.opening.length - contained.length;
  const base =
    membership.base === undefined ? undefined : prSubject(membership.base);
  return [
    ...contained.map((sha) => ({
      to: commitSubject(sha),
      rel: "contains" as const,
    })),
    ...(base && base !== self && (opened.get(base) ?? openedAt) < openedAt
      ? [{ to: base, rel: "refs" as const }]
      : []),
  ];
};

const addTrail = (trail: Trail, context: TrailContext) => {
  const { byNumber, hindsight, label, events } = context;
  const { pr: final, history, commits, deploys } = trail;
  const self = prSubject(final.number);
  const openedAt = at(final.createdAt);
  const { pr, shown, events: lifecycle } = lifecycleEvents(trail, byNumber);
  events.push(...lifecycle, ...commits.map(commitEvent));
  const shownText = `${shown.title}\n${shown.body}`;
  const opening = openingEdges(trail, self, openedAt, context);
  if (history.body !== null && opening) {
    label(
      `pr-${pr.number}-opened`,
      openedAt,
      idBearing(shownText) ? "pr-id" : "pr-free",
      trail.id,
      opening,
      `${pr.title}\n${pr.body}`,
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
      commit.whileOpen ? [{ to: self, rel: "child_of" }] : [],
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
      at(run.completed_at),
      "deploy",
      trail.id,
      shipped ? [{ to: self, rel: "ships" }] : [],
      run.display_title,
      self
    );
  }
};

export const githubSplit = (
  split: V2Split,
  pullRequests: readonly SnapshotPullRequest[] = loadSnapshot().pullRequests,
  histories: ReadonlyMap<number, PrHistory> = loadHistory()
) => {
  const trails = trailsOf(split, pullRequests, histories);
  const known = new Set(pullRequests.map(({ number }) => prSubject(number)));
  const opened = new Map(
    trails.map(({ pr }) => [prSubject(pr.number), at(pr.createdAt)])
  );
  const byNumber = new Map(trails.map((trail) => [trail.pr.number, trail]));
  const pushed = new Set(
    trails.flatMap(({ commits }) => commits.map(({ sha }) => sha))
  );
  const hindsight = hindsightGuard(pullRequests);
  const events: FixtureEvent[] = [];
  const labels: Label[] = [];
  const label = structuralLabeller(known, opened, hindsight, labels);
  const dropped = {
    deploys: unfinishedDeploys(split),
    openingContains: 0,
    openings: 0,
  };
  const context = {
    byNumber,
    dropped,
    pushed,
    opened,
    hindsight,
    label,
    events,
  };
  for (const trail of trails) {
    addTrail(trail, context);
  }
  return { trails, events, labels, dropped: dropped satisfies Dropped };
};
