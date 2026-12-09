import { describe, expect, test } from "bun:test";
import { DateTime, Effect, Either, Option } from "effect";
import type {
  ContainedPulls,
  MergedPull,
} from "../../../src/sources/github/contained-pulls";
import checkRun from "./fixtures/check_run.completed.json";
import checkSuite from "./fixtures/check_suite.completed.json";
import deployment from "./fixtures/deployment.created.json";
import deploymentStatus from "./fixtures/deployment_status.success.json";
import comment from "./fixtures/issue_comment.created.json";
import orgComment from "./fixtures/issue_comment.created.org.json";
import issue from "./fixtures/issues.opened.json";
import orgIssue from "./fixtures/issues.opened.org.json";
import botPull from "./fixtures/pull_request.bot.json";
import closed from "./fixtures/pull_request.closed.json";
import edited from "./fixtures/pull_request.edited.json";
import merged from "./fixtures/pull_request.merged.json";
import opened from "./fixtures/pull_request.opened.json";
import orgPull from "./fixtures/pull_request.opened.org.json";
import reopened from "./fixtures/pull_request.reopened.json";
import review from "./fixtures/pull_request_review.approved.json";
import orgReview from "./fixtures/pull_request_review.approved.org.json";
import push from "./fixtures/push.json";
import { map, mapped } from "./github-map";

const at = (draft: { event: { occurredAt?: DateTime.Utc } }) =>
  Option.fromNullable(draft.event.occurredAt).pipe(
    Option.map(DateTime.formatIso),
    Option.getOrUndefined
  );

const types = (drafts: ReturnType<typeof mapped>) =>
  drafts.map(({ event }) => String(event.type));

const only = (name: string, body: unknown) => {
  const [first, ...rest] = mapped(name, body);
  expect(rest).toEqual([]);
  if (first === undefined) {
    throw new Error("expected one mapped event");
  }
  return first;
};

describe("github adapter", () => {
  test("a pull request opened is keyed pr:{repo}:{n}:opened and keeps the context the linker reads", () => {
    const result = only("pull_request", opened);
    expect(result.eventKey).toBe("pr:acme/shop:12:opened");
    expect(result.refTier).toBe("verified");
    expect(result.event).toMatchObject({
      type: "github.pull_request.opened",
      subject: "github:acme/shop/pull/12",
      actor: "github:user:ada",
      title: "Fix checkout totals",
      text: "Rounds the cart total once.",
      data: {
        repo: "acme/shop",
        repositoryId: "77",
        number: 12,
        state: "open",
        headRef: "ada/fix-totals",
        headSha: "aaa1111",
        base: "main",
        author: "ada",
        pullAuthor: "github:user:ada",
        labels: ["bug"],
        requestedReviewers: ["grace"],
        commits: 2,
        changedFiles: 3,
        createdAt: "2026-12-01T09:00:00Z",
      },
    });
    expect(at(result)).toBe("2026-12-01T09:00:00.000Z");
    expect(result.event).toMatchObject({
      refs: [{ to: "github:acme/shop/commit/aaa1111", rel: "parent_of" }],
    });
  });

  test("a merge is keyed pr:{repo}:{n}:merged:{merge_commit_sha} and the merge commit is a verified merged_as edge", () => {
    const result = only("pull_request", merged);
    expect(result.eventKey).toBe("pr:acme/shop:12:merged:bbb2222");
    expect(result.refTier).toBe("verified");
    expect(result.event).toMatchObject({
      type: "github.pull_request.merged",
      actor: "github:user:grace",
      refs: [
        { to: "github:acme/shop/commit/aaa1111", rel: "parent_of" },
        { to: "github:acme/shop/commit/bbb2222", rel: "merged_as" },
      ],
      data: { state: "merged", mergeCommitSha: "bbb2222" },
    });
    expect(at(result)).toBe("2026-12-02T10:00:00.000Z");
    expect(result.event).toMatchObject({});
  });

  test("a promotion from the default branch claims only its own merge commit, never the head it promotes", () => {
    const promote = <T extends { repository: object }>(body: T) => ({
      ...body,
      repository: { ...body.repository, default_branch: "ada/fix-totals" },
    });
    expect(only("pull_request", promote(opened)).event).toMatchObject({
      refs: [],
    });
    expect(only("pull_request", promote(merged)).event).toMatchObject({
      refs: [{ to: "github:acme/shop/commit/bbb2222", rel: "merged_as" }],
    });
  });

  test("a merge ships the pull requests GitHub records among its commits", () => {
    const asked: MergedPull[] = [];
    const contained: ContainedPulls = (pull) => {
      asked.push(pull);
      return Effect.succeed([4, 5]);
    };
    const installed = { ...merged, installation: { id: 7 } };
    expect(
      mapped("pull_request", installed, undefined, contained)[0]?.event
    ).toMatchObject({
      refs: [
        { to: "github:acme/shop/commit/aaa1111", rel: "parent_of" },
        { to: "github:acme/shop/commit/bbb2222", rel: "merged_as" },
        { to: "github:acme/shop/pull/4", rel: "ships" },
        { to: "github:acme/shop/pull/5", rel: "ships" },
      ],
    });
    expect(asked).toEqual([
      {
        installationId: 7,
        mergedAt: merged.pull_request.merged_at,
        number: merged.pull_request.number,
        repo: "acme/shop",
      },
    ]);
    mapped(
      "pull_request",
      { ...opened, installation: { id: 7 } },
      undefined,
      contained
    );
    const { installation: _, ...webhook } = merged;
    mapped("pull_request", webhook, undefined, contained);
    expect(asked).toHaveLength(1);
  });

  test("a close without a merge, an edit and a reopen each get their own key", () => {
    expect(only("pull_request", closed).eventKey).toBe(
      "pr:acme/shop:12:closed:2026-12-02T10:00:00Z"
    );
    expect(only("pull_request", edited).event).toMatchObject({
      type: "github.pull_request.edited",
      title: "Fix checkout total rounding",
    });
    const reopenedPull = only("pull_request", {
      ...reopened,
      sender: { login: "maintainer", type: "User" },
    });
    expect(reopenedPull.eventKey).toBe(
      "pr:acme/shop:12:reopened:2026-12-03T08:00:00Z"
    );
    expect(reopenedPull.event).toMatchObject({
      type: "github.pull_request.reopened",
      actor: "github:user:maintainer",
      data: { pullAuthor: "github:user:ada" },
    });
    expect(at(reopenedPull)).toBe("2026-12-03T08:00:00.000Z");
  });

  test("a submitted review lands on the pull request with its body and state", () => {
    const result = only("pull_request_review", review);
    expect(result.eventKey).toBe("review:acme/shop:12:501");
    expect(result.event).toMatchObject({
      type: "github.review.approved",
      subject: "github:acme/shop/pull/12",
      text: "Looks right to me",
      data: { state: "approved", commitSha: "aaa1111" },
    });
  });

  test("changes requested keeps the PR author separate from the reviewer", () => {
    const result = only("pull_request_review", {
      ...review,
      sender: { login: "maintainer", type: "User" },
      review: {
        ...review.review,
        state: "changes_requested",
        user: { login: "grace", type: "User" },
      },
    });
    expect(result.event).toMatchObject({
      type: "github.review.changes_requested",
      actor: "github:user:grace",
      title: opened.pull_request.title,
      data: { pullAuthor: "github:user:ada" },
    });
  });

  test("a comment on a pull request lands on the pull request, and issue comments are not inline review comments", () => {
    expect(only("issue_comment", comment).event).toMatchObject({
      type: "github.comment.created",
      subject: "github:acme/shop/pull/12",
      text: "Is this also the cause of the 500s?",
    });
    expect(types(mapped("pull_request_review_comment", comment))).toEqual([
      "github.received",
    ]);
  });

  test("an issue opened is keyed issue:{repo}:{n}:opened with its title, body and labels", () => {
    const result = only("issues", issue);
    expect(result.eventKey).toBe("issue:acme/shop:40:opened");
    expect(result.event).toMatchObject({
      type: "github.issue.opened",
      subject: "github:acme/shop/issues/40",
      title: "Totals are off by a cent",
      text: "Seen on carts over 100 items",
      data: { labels: ["bug"], createdAt: "2026-11-30T09:00:00Z" },
    });
  });

  test("an issue closed as not planned keeps GitHub's state reason", () => {
    const notPlanned = {
      ...issue,
      action: "closed",
      issue: { ...issue.issue, state: "closed", state_reason: "not_planned" },
    };
    expect(only("issues", notPlanned).event).toMatchObject({
      type: "github.issue.closed",
      data: { state: "closed", stateReason: "not_planned" },
    });
  });

  test("a push maps one event per commit, with message and changed file paths", () => {
    const events = mapped("push", push);
    expect(events.map((event) => event.eventKey)).toEqual([
      "commit:acme/shop:main:bbb2222",
      "commit:acme/shop:main:ccc3333",
    ]);
    expect(events[0]?.event).toMatchObject({
      type: "github.commit.pushed",
      subject: "github:acme/shop/commit/bbb2222",
      title: "Fix checkout totals (#12)",
      text: "Fix checkout totals (#12)\n\nRound once at the end.",
      data: {
        sha: "bbb2222",
        branch: "main",
        author: "ada",
        modified: ["checkout/totals.ts"],
      },
    });
    expect(events[1]?.event).toMatchObject({
      title: "Add totals test",
      data: { author: "Ada", added: ["checkout/totals.test.ts"] },
    });
  });

  test("commits merged into the default branch belong to the push's head commit", () => {
    const eventsOf = (body: unknown) =>
      mapped("push", body).map(({ event }) => event);
    const unlinked = [{ refs: [] }, { refs: [] }];
    expect(eventsOf({ ...push, after: "ccc3333" })).toMatchObject([
      { refs: [{ to: "github:acme/shop/commit/ccc3333", rel: "child_of" }] },
      { refs: [] },
    ]);
    expect(
      eventsOf({ ...push, after: "ccc3333", ref: "refs/heads/ada/fix-totals" })
    ).toMatchObject(unlinked);
    expect(eventsOf(push)).toMatchObject(unlinked);
  });

  test("a pushed tag, a deleted branch or a push without commits records nothing", () => {
    expect(types(mapped("push", { ...push, ref: "refs/tags/v1" }))).toEqual([]);
    expect(types(mapped("push", { ...push, deleted: true }))).toEqual([]);
    expect(types(mapped("push", { ...push, commits: [] }))).toEqual([]);
  });

  test("a big push is capped at the output limit and a very long branch keeps its slots in bounds", () => {
    const branch = "feature/".padEnd(400, "x");
    const commits = Array.from({ length: 250 }, (_, index) => ({
      ...push.commits[0],
      id: `sha${String(index).padStart(37, "0")}`,
    }));
    const events = mapped("push", {
      ...push,
      ref: `refs/heads/${branch}`,
      commits,
    });
    expect(events).toHaveLength(100);
    expect(events.every(({ slot }) => slot.length <= 200)).toBe(true);
    expect(new Set(events.map(({ slot }) => slot)).size).toBe(100);
    expect(events[0]?.event).toMatchObject({ data: { branch } });
  });

  test("long branches that differ only at the end keep distinct, deterministic keys", () => {
    const prefix = "feature/".padEnd(399, "x");
    const pushed = (suffix: string) =>
      mapped("push", {
        ...push,
        ref: `refs/heads/${prefix}${suffix}`,
        commits: push.commits.slice(0, 1),
      });
    const [a] = pushed("a");
    const [b] = pushed("b");
    expect(a?.eventKey).not.toBe(b?.eventKey);
    expect(a?.slot).not.toBe(b?.slot);
    expect(pushed("a")).toEqual(pushed("a"));
  });

  test("plain org and repo webhooks without an installation map like app deliveries", () => {
    expect(only("pull_request", orgPull).eventKey).toBe(
      "pr:acme/shop:12:opened"
    );
    expect(only("pull_request_review", orgReview).eventKey).toBe(
      "review:acme/shop:12:501"
    );
    expect(only("issues", orgIssue).eventKey).toBe("issue:acme/shop:40:opened");
    expect(types([only("issue_comment", orgComment)])).toEqual([
      "github.comment.created",
    ]);
  });

  test("checks use check_suite, so one push fires once", () => {
    const result = only("check_suite", checkSuite);
    expect(result.eventKey).toBe("check_suite:acme/shop:700:completed");
    expect(result.event).toMatchObject({
      type: "github.check_suite.completed",
      data: { sha: "bbb2222", conclusion: "failure", pullRequests: [12] },
      refs: [{ to: "github:acme/shop/pull/12", rel: "child_of" }],
    });
    const shared = only("check_suite", {
      ...checkSuite,
      check_suite: {
        ...checkSuite.check_suite,
        pull_requests: [{ number: 12 }, { number: 13 }],
      },
    });
    expect(shared.event).toMatchObject({
      refs: [{ to: "github:acme/shop/commit/bbb2222", rel: "checks" }],
    });
    expect(
      mapped("check_suite", { ...checkSuite, action: "requested" })
    ).toEqual([]);
  });

  test("a completed check run keeps its name, app and timing, never the pusher", () => {
    const result = only("check_run", checkRun);
    expect(result.eventKey).toBe("check_run:acme/shop:9001:completed");
    expect(result.event).toMatchObject({
      type: "github.check_run.completed",
      subject: "github:acme/shop/check_run/9001",
      title: "CI / test failure on bbb2222",
      url: "https://github.com/acme/shop/runs/9001",
      data: {
        sha: "bbb2222",
        name: "CI / test",
        conclusion: "failure",
        app: "github-actions",
        appName: "GitHub Actions",
        branch: "main",
        startedAt: "2026-12-02T10:01:56Z",
        completedAt: "2026-12-02T10:05:00Z",
        pullRequests: [12],
      },
      refs: [{ to: "github:acme/shop/pull/12", rel: "child_of" }],
    });
    expect(at(result)).toBe("2026-12-02T10:05:00.000Z");
    expect(mapped("check_run", { ...checkRun, action: "created" })).toEqual([]);
  });

  test("a deployment and its statuses ship the deployed sha as verified edges", () => {
    const created = only("deployment", deployment);
    const done = only("deployment_status", deploymentStatus);
    expect(created.eventKey).toBe("deployment:acme/shop:800:created");
    expect(done.eventKey).toBe("deployment:acme/shop:800:success");
    expect(done.event).toMatchObject({
      type: "github.deployment.success",
      subject: "github:acme/shop/deployments/800",
      refs: [{ to: "github:acme/shop/commit/bbb2222", rel: "ships" }],
      data: { sha: "bbb2222", environment: "production", repo: "acme/shop" },
    });
    expect(created.event.refs).toEqual(done.event.refs);
  });

  test("only a production environment deploys; the rest are previews", () => {
    const typeOf = (environment: string, flags: Record<string, boolean> = {}) =>
      String(
        only("deployment_status", {
          ...deploymentStatus,
          deployment: { ...deploymentStatus.deployment, environment, ...flags },
          deployment_status: {
            ...deploymentStatus.deployment_status,
            environment,
          },
        }).event.type
      );
    expect(
      [
        "production",
        "Production – shop",
        "prod_eu",
        "production2",
        "Preview",
        "staging",
        "productivity",
      ].map((environment) => typeOf(environment))
    ).toEqual([
      "github.deployment.success",
      "github.deployment.success",
      "github.deployment.success",
      "github.deployment.success",
      "github.preview.success",
      "github.preview.success",
      "github.preview.success",
    ]);
    expect(typeOf("live", { production_environment: true })).toBe(
      "github.deployment.success"
    );
    expect(typeOf("production", { production_environment: false })).toBe(
      "github.preview.success"
    );
    expect(typeOf("production", { transient_environment: true })).toBe(
      "github.preview.success"
    );
  });

  test("events from our own GitHub App are dropped before mapping", () => {
    expect(mapped("pull_request", opened, "ada")).toEqual([]);
    expect(mapped("pull_request", edited, "ada")).toEqual([]);
    expect(mapped("push", push, "ada")).toEqual([]);
    expect(mapped("deployment_status", deploymentStatus, "ada")).toEqual([]);
    expect(mapped("pull_request", merged, "ada")).toHaveLength(1);
  });

  test("an event the mappers don't know lands as github.received with its event and action", () => {
    expect(only("star", { action: "created" }).event).toMatchObject({
      type: "github.received",
      data: { event: "star", action: "created" },
    });
  });

  test("a known event whose action maps to nothing records nothing", () => {
    expect(mapped("pull_request", { ...opened, action: "labeled" })).toEqual(
      []
    );
  });

  test("a known event with an unreadable payload fails the mapping", () => {
    expect(Either.isLeft(map("push", { ref: 1 }))).toBe(true);
  });

  test("every mapped field records its author: owner, human or agent", () => {
    const human = only("pull_request", merged).event.data as {
      provenance: Record<string, string>;
    };
    expect(human.provenance).toMatchObject({
      title: "human",
      text: "human",
      "data.labels": "human",
      "data.headRef": "owner",
      "data.mergeCommitSha": "owner",
      "data.repo": "owner",
      "data.state": "owner",
    });
    const bot = only("pull_request", botPull).event.data as {
      provenance: Record<string, string>;
    };
    expect(new Set(Object.values(bot.provenance))).toEqual(new Set(["agent"]));
    expect(String(only("pull_request", botPull).event.actor)).toBe(
      "github:bot:dependabot[bot]"
    );
  });
  test("the sender's GitHub avatar rides on the event, and only from GitHub's avatar host", () => {
    const bot = only("pull_request", botPull).event.data as {
      actorImage?: string;
    };
    expect(bot.actorImage).toBe(
      "https://avatars.githubusercontent.com/in/29110?v=4"
    );
    const human = only("pull_request", merged).event.data as {
      actorImage?: string;
    };
    expect(human.actorImage).toBeUndefined();
  });
});
