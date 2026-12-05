import { expect, test } from "bun:test";
import { runsOf } from "../../../../src/links/linker-runs";
import { inputsOf } from "../../../../tests/links/inputs";
import { cuesOf } from "./cues";
import { cuesSplit } from "./split";

const org = "org_a";
const sha = "b".repeat(40);

const drafts = [
  {
    organizationId: org,
    type: "github.pull_request.opened",
    subject: "github:alpha/api/pull/1",
    data: { headRef: "feat-one" },
    minute: 0,
  },
  {
    organizationId: org,
    type: "github.pull_request.opened",
    subject: "github:alpha/api/pull/2",
    data: { headRef: "feat-two" },
    minute: 1,
  },
  {
    organizationId: org,
    type: "github.pull_request.merged",
    subject: "github:alpha/api/pull/1",
    data: { mergeCommitSha: sha },
    minute: 2,
  },
  {
    organizationId: org,
    type: "github.deployment.succeeded",
    subject: "github:alpha/api/deployments/9",
    data: { sha },
    text: "Follow-up to https://github.com/alpha/api/pull/2",
    minute: 3,
  },
];
const events = inputsOf(drafts);

const splitOf = (list: Parameters<typeof inputsOf>[0], at: number) => {
  const inputs = inputsOf(list);
  const run = runsOf(inputs, { members: [] }).get(org);
  const focal = inputs[at];
  if (!(run && focal)) {
    throw new Error("fixture did not build");
  }
  const { structural, links } = cuesSplit(run, focal);
  return [...structural, ...links].map(({ relation, target }) => [
    relation,
    target,
  ]);
};

const opened = (number: number, minute: number, data = {}) => ({
  organizationId: org,
  type: "github.pull_request.opened",
  subject: `github:alpha/api/pull/${number}`,
  data: { headRef: `feat-${number}`, baseRef: "main", ...data },
  minute,
});

test("a deploy ships the PR it built and refs a PR its text names", () => {
  const run = runsOf(events, { members: [] }).get(org);
  const deploy = events[3];
  if (!(run && deploy)) {
    throw new Error("fixture did not build");
  }
  expect(cuesOf(run, deploy).map(({ target }) => target)).toContain(
    "github:alpha/api/pull/2"
  );
  const { structural, links } = cuesSplit(run, deploy);
  expect(structural.map(({ relation, target }) => [relation, target])).toEqual([
    ["ships", "github:alpha/api/pull/1"],
  ]);
  expect(links.map(({ relation, target }) => [relation, target])).toEqual([
    ["refs", "github:alpha/api/pull/2"],
  ]);
});

test("a deploy whose notes list the PR it ships and another touches the other", () => {
  const notes = {
    ...drafts[3],
    text: "Release notes\n- https://github.com/alpha/api/pull/1\n- https://github.com/alpha/api/pull/2",
  };
  expect(splitOf([...drafts.slice(0, 3), notes], 3)).toEqual([
    ["ships", "github:alpha/api/pull/1"],
    ["touches", "github:alpha/api/pull/2"],
  ]);
});

test("a deploy naming the PR it ships and a ticket touches the ticket, since it names several items", () => {
  const ticket = {
    organizationId: org,
    type: "linear.issue.created",
    subject: "linear:SC-3",
    data: { identifier: "SC-3" },
    minute: 0,
  };
  const notes = {
    ...drafts[3],
    text: "Release notes\n- https://github.com/alpha/api/pull/1 (SC-3)",
  };
  expect(splitOf([ticket, ...drafts.slice(0, 3), notes], 4)).toEqual([
    ["ships", "github:alpha/api/pull/1"],
    ["touches", "linear:SC-3"],
  ]);
});

test("a deploy ships every PR merged with its SHA", () => {
  const merged = (number: number, minute: number) => ({
    organizationId: org,
    type: "github.pull_request.merged",
    subject: `github:alpha/api/pull/${number}`,
    data: { mergeCommitSha: sha },
    minute,
  });
  expect(
    splitOf(
      [
        opened(1, 0),
        opened(2, 1),
        merged(1, 2),
        merged(2, 3),
        { ...drafts[3], text: "", minute: 4 },
      ],
      4
    ).sort()
  ).toEqual([
    ["ships", "github:alpha/api/pull/1"],
    ["ships", "github:alpha/api/pull/2"],
  ]);
});

test("a PR opened onto another open PR's head branch refs that PR", () => {
  expect(
    splitOf([opened(1, 0), opened(2, 1, { baseRef: "feat-1" })], 1)
  ).toEqual([["refs", "github:alpha/api/pull/1"]]);
});

test("a squash-merge commit implements the PR in its title suffix and refs any other", () => {
  const commit = {
    organizationId: org,
    type: "github.commit.pushed",
    subject: `github:alpha/api/commit/${sha}`,
    data: { sha, branch: "main" },
    title: "Retry webhooks, see #41 (#42)",
    minute: 2,
  };
  expect(splitOf([opened(41, 0), opened(42, 1), commit], 2)).toEqual([
    ["refs", "github:alpha/api/pull/41"],
    ["implements", "github:alpha/api/pull/42"],
  ]);
});

test("a ticket key implements only from a PR title and refs from its body", () => {
  const ticket = {
    organizationId: org,
    type: "linear.issue.created",
    subject: "linear:SC-3",
    data: { identifier: "SC-3" },
    minute: 0,
  };
  expect(
    splitOf([ticket, { ...opened(1, 1), title: "SC-3: sync calendar" }], 1)
  ).toEqual([["implements", "linear:SC-3"]]);
  expect(
    splitOf(
      [
        ticket,
        { ...opened(1, 1), title: "Calendar sync", text: "Part of SC-3" },
      ],
      1
    )
  ).toEqual([["refs", "linear:SC-3"]]);
});
