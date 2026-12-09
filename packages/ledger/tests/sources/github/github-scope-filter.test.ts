import { describe, expect, test } from "bun:test";
import {
  DEFAULT_BRANCH,
  DEFAULT_GITHUB_SCOPE,
  type GithubScope,
  githubScopeOf,
} from "../../../src/schema/github-scope";
import {
  branchMatches,
  inGithubScope,
} from "../../../src/sources/github/github-scope-filter";
import checkRun from "./fixtures/check_run.completed.json";
import checkSuite from "./fixtures/check_suite.completed.json";
import comment from "./fixtures/issue_comment.created.json";
import issue from "./fixtures/issues.opened.json";
import merged from "./fixtures/pull_request.merged.json";
import opened from "./fixtures/pull_request.opened.json";
import review from "./fixtures/pull_request_review.approved.json";
import push from "./fixtures/push.json";

const scoped = (change: Partial<GithubScope>): GithubScope => ({
  ...DEFAULT_GITHUB_SCOPE,
  ...change,
});

const pushTo = (ref: string, defaultBranch = "main") =>
  JSON.stringify({
    ...push,
    ref,
    repository: { ...push.repository, default_branch: defaultBranch },
  });

describe("GitHub activity scope", () => {
  test("the default scope records everything except pushes off the default branch", () => {
    expect(
      inGithubScope(
        DEFAULT_GITHUB_SCOPE,
        "pull_request",
        JSON.stringify(opened)
      )
    ).toBe(true);
    expect(
      inGithubScope(DEFAULT_GITHUB_SCOPE, "push", pushTo("refs/heads/main"))
    ).toBe(true);
    expect(
      inGithubScope(DEFAULT_GITHUB_SCOPE, "push", pushTo("refs/heads/feature"))
    ).toBe(false);
  });

  test("a turned off family drops its events", () => {
    const scope = scoped({
      issues: { enabled: false, actions: ["opened", "commented"] },
    });
    expect(inGithubScope(scope, "issue_comment", JSON.stringify(comment))).toBe(
      false
    );
  });

  test("pull request actions filter merged and opened separately", () => {
    const scope = scoped({ pulls: { enabled: true, actions: ["merged"] } });
    expect(inGithubScope(scope, "pull_request", JSON.stringify(merged))).toBe(
      true
    );
    expect(inGithubScope(scope, "pull_request", JSON.stringify(opened))).toBe(
      false
    );
  });

  test("failures only drops passing check suites", () => {
    const scope = scoped({ checks: { enabled: true, actions: ["failed"] } });
    const passing = {
      ...checkSuite,
      check_suite: { ...checkSuite.check_suite, conclusion: "success" },
    };
    const failing = {
      ...checkSuite,
      check_suite: { ...checkSuite.check_suite, conclusion: "failure" },
    };
    expect(inGithubScope(scope, "check_suite", JSON.stringify(passing))).toBe(
      false
    );
    expect(inGithubScope(scope, "check_suite", JSON.stringify(failing))).toBe(
      true
    );
    const run = (conclusion: string) =>
      JSON.stringify({
        ...checkRun,
        check_run: { ...checkRun.check_run, conclusion },
      });
    expect(inGithubScope(scope, "check_run", run("success"))).toBe(false);
    expect(inGithubScope(scope, "check_run", run("failure"))).toBe(true);
  });

  test("branch patterns match globs and the default branch", () => {
    const branches = [DEFAULT_BRANCH, "release/*"];
    expect(branchMatches(branches, "trunk", "trunk")).toBe(true);
    expect(branchMatches(branches, "release/1.2", "main")).toBe(true);
    expect(branchMatches(branches, "releases", "main")).toBe(false);
    expect(branchMatches(branches, "feature/release/x", "main")).toBe(false);
  });

  test("actions that map to no Ledger event are dropped at the door", () => {
    const dropped = (event: string, body: object) =>
      inGithubScope(DEFAULT_GITHUB_SCOPE, event, JSON.stringify(body));
    expect(dropped("pull_request", { ...opened, action: "labeled" })).toBe(
      false
    );
    expect(
      dropped("pull_request_review", {
        ...review,
        action: "dismissed",
      })
    ).toBe(false);
    expect(
      dropped("check_suite", {
        ...checkSuite,
        action: "requested",
        check_suite: { ...checkSuite.check_suite, conclusion: null },
      })
    ).toBe(false);
    expect(dropped("issue_comment", { ...comment, action: "edited" })).toBe(
      false
    );
    expect(dropped("issues", { ...issue, action: "edited" })).toBe(false);
    expect(dropped("issue_comment", comment)).toBe(true);
    expect(dropped("pull_request_review", review)).toBe(true);
  });

  test("tags are never recorded as pushes", () => {
    expect(
      inGithubScope(DEFAULT_GITHUB_SCOPE, "push", pushTo("refs/tags/v1"))
    ).toBe(false);
  });

  test("a missing or invalid stored scope falls back to the default", () => {
    expect(githubScopeOf(null)).toEqual(DEFAULT_GITHUB_SCOPE);
    expect(githubScopeOf({ recordNew: "yes" })).toEqual(DEFAULT_GITHUB_SCOPE);
  });
});
