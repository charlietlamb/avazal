import { describe, expect, test } from "bun:test";
import { githubRunId } from "@avazal/agents/services/run-ids";
import type { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import type { GithubEvent } from "@avazal/schema/ambient/triggers/github-event";
import {
  type GithubRepositoryId,
  type GithubWhen,
  NEW_GITHUB,
} from "@avazal/schema/ambient/triggers/github-when";
import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { githubMatches } from "../src/domain/triggers/github-match";

const DELIVERY = "6f1c2a52-0b0e-4d6f-9c1a-3a0f5a4d2b11";

const repo = (id: string) => id as GithubRepositoryId;

const event = (patch: Partial<GithubEvent> = {}): GithubEvent =>
  ({
    family: "pullRequests",
    event: "opened",
    deliveryId: DELIVERY,
    installationId: "7",
    repositoryId: repo("42"),
    repositoryName: "acme/api",
    branch: "main",
    number: 9,
    title: "Fix it",
    url: "https://github.com/acme/api/pull/9",
    actor: { login: "ada", type: "User" },
    ...patch,
  }) as GithubEvent;

const issueEvent = (patch: Partial<GithubEvent> = {}) =>
  event({
    family: "issues",
    event: "opened",
    branch: null,
    ...patch,
  } as Partial<GithubEvent>);

const watching = (
  github: Partial<GithubWhen>,
  patch: Partial<Trigger> = {}
): Trigger => ({
  id: TriggerId.make("trg_a"),
  name: "Watch",
  scope: "team",
  when: { sources: [{ ...NEW_GITHUB, ...github }], fitsPrompt: false },
  routes: [],
  agent: {
    _tag: "Connected",
    connectionId: "acred_a" as AgentConnectionId,
    targetId: "demo",
  },
  prompt: "Review it.",
  ownerId: "u_owner",
  enabled: true,
  paused: null,
  lastRunAt: null,
  sensitivity: "standard",
  suggested: false,
  ...patch,
});

const only = <A>(...values: [A, ...A[]]) => ({ _tag: "Only", values }) as const;

const matched = (trigger: Trigger, fired: GithubEvent) =>
  githubMatches([trigger], fired).length === 1;

describe("githubMatches family and event", () => {
  test("any pull request activity matches every pull request event", () => {
    expect(matched(watching({}), event())).toBe(true);
    expect(matched(watching({}), event({ event: "merged" }))).toBe(true);
  });

  test("a trigger without the issues family ignores issues", () => {
    expect(matched(watching({}), issueEvent())).toBe(false);
  });

  test("a trigger without the pull request family ignores them", () => {
    const issuesOnly = watching({
      pullRequests: undefined,
      issues: { _tag: "Any" },
    });
    expect(matched(issuesOnly, event())).toBe(false);
    expect(matched(issuesOnly, issueEvent())).toBe(true);
  });

  test("only picked events match", () => {
    const merged = watching({ pullRequests: only("merged") });
    expect(matched(merged, event({ event: "merged" }))).toBe(true);
    expect(matched(merged, event({ event: "closed" }))).toBe(false);
  });

  test("picked issue events filter issues", () => {
    const labeled = watching({
      pullRequests: undefined,
      issues: only("labeled"),
    });
    expect(matched(labeled, issueEvent({ event: "labeled" }))).toBe(true);
    expect(matched(labeled, issueEvent({ event: "opened" }))).toBe(false);
  });
});

describe("githubMatches repositories and branches", () => {
  test("picked repositories filter", () => {
    const api = watching({ repositories: only(repo("42")) });
    expect(matched(api, event())).toBe(true);
    expect(matched(api, event({ repositoryId: repo("43") }))).toBe(false);
  });

  test("picked branches filter pull requests by base branch", () => {
    const main = watching({ branches: only("main") });
    expect(matched(main, event())).toBe(true);
    expect(matched(main, event({ branch: "dev" }))).toBe(false);
  });

  test("picked branches exclude events with no branch", () => {
    const main = watching({ branches: only("main"), issues: { _tag: "Any" } });
    expect(matched(main, issueEvent())).toBe(false);
    expect(matched(main, event({ event: "commented", branch: null }))).toBe(
      false
    );
  });

  test("any branch matches events with no branch", () => {
    const anywhere = watching({ issues: { _tag: "Any" } });
    expect(matched(anywhere, issueEvent())).toBe(true);
    expect(matched(anywhere, event({ branch: null }))).toBe(true);
  });
});

describe("githubMatches trigger state", () => {
  test("disabled, paused and agentless triggers never match", () => {
    const paused = {
      reason: "daily_limit",
      until: null,
      since: new Date(0),
    } as const;
    expect(matched(watching({}, { enabled: false }), event())).toBe(false);
    expect(matched(watching({}, { paused }), event())).toBe(false);
    expect(matched(watching({}, { agent: null }), event())).toBe(false);
  });

  test("a trigger without a GitHub source never matches", () => {
    const schedule = watching(
      {},
      {
        when: {
          sources: [
            { _tag: "Schedule", days: ["mon"], at: "09:00", reads: [] },
          ],
          fitsPrompt: false,
        } as unknown as Trigger["when"],
      }
    );
    expect(matched(schedule, event())).toBe(false);
  });

  test("keeps every matching trigger", () => {
    const first = watching({});
    const second = watching({}, { id: TriggerId.make("trg_b") });
    expect(githubMatches([first, second], event())).toHaveLength(2);
  });
});

describe("githubRunId", () => {
  test("is stable for the same trigger and delivery", () => {
    expect(githubRunId("org", "trg_a", DELIVERY)).toBe(
      githubRunId("org", "trg_a", DELIVERY)
    );
  });

  test("differs per trigger, delivery and organization", () => {
    const base = githubRunId("org", "trg_a", DELIVERY);
    expect(githubRunId("org", "trg_b", DELIVERY)).not.toBe(base);
    expect(githubRunId("org", "trg_a", "other")).not.toBe(base);
    expect(githubRunId("org2", "trg_a", DELIVERY)).not.toBe(base);
  });
});
