import { expect, test } from "bun:test";
import type { EventView } from "@/ledger/api/contract/event";
import { workStateOf } from "@/ledger/components/state-icon/work-state";

const event = (type: string, data: Record<string, unknown> = {}) =>
  ({ type, title: "Fix VAT", data, refs: [] }) as unknown as EventView;

const moved = (stateType: unknown, state = "Some name") =>
  workStateOf(event("linear.issue.moved", { state, stateType }));

const LINEAR: Readonly<Record<string, string>> = {
  triage: "triage",
  backlog: "backlog",
  unstarted: "todo",
  started: "doing",
  completed: "done",
  canceled: "canceled",
};

const GITHUB: readonly (readonly [string, Record<string, unknown>, string])[] =
  [
    ["github.pull_request.opened", {}, "pr-open"],
    ["github.pull_request.opened", { draft: true }, "pr-draft"],
    ["github.pull_request.edited", { state: "open", draft: false }, "pr-open"],
    ["github.pull_request.merged", {}, "pr-merged"],
    ["github.pull_request.edited", { state: "merged" }, "pr-merged"],
    ["github.pull_request.closed", {}, "pr-closed"],
    ["github.pull_request.edited", { state: "closed" }, "pr-closed"],
    ["github.issue.opened", {}, "issue-open"],
    ["github.issue.reopened", {}, "issue-open"],
    ["github.issue.closed", { stateReason: "completed" }, "issue-closed"],
    ["github.issue.closed", {}, "issue-closed"],
    [
      "github.issue.closed",
      { stateReason: "not_planned" },
      "issue-not-planned",
    ],
    ["vercel.deployment.succeeded", {}, "done"],
    ["vercel.deployment.failed", {}, "blocked"],
  ];

test("every Linear state type has its own icon", () => {
  for (const [stateType, icon] of Object.entries(LINEAR)) {
    expect(moved(stateType)).toBe(icon as never);
  }
});

test("a Linear state is read from its type, never its name", () => {
  expect(moved("unstarted", "In Progress")).toBe("todo");
  expect(moved(undefined, "In Progress")).toBeUndefined();
  expect(moved("paused", "Done")).toBeUndefined();
  expect(moved(4)).toBeUndefined();
});

test("GitHub pull requests, issues and deploys map to their state", () => {
  for (const [type, data, icon] of GITHUB) {
    expect([type, workStateOf(event(type, data))]).toEqual([type, icon]);
  }
});

test("events that carry no work state show no icon", () => {
  for (const type of [
    "github.review.approved",
    "github.comment.created",
    "slack.message.posted",
    "linear.comment.created",
    "something.unknown",
  ]) {
    expect(workStateOf(event(type, { state: "approved" }))).toBeUndefined();
  }
});
