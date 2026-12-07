import { Effect } from "effect";
import { openPull } from "../harness/github-steps";
import { createIssue } from "../harness/linear-steps";
import { type Say, say } from "../harness/slack-steps";
import type { Org } from "../harness/synthetic-org";
import {
  type Issue,
  issues,
  type Pull,
  pulls,
  REPO,
  type Who,
} from "../org/cast";

export type Subjects = Record<string, string>;

export interface LinkingStory {
  readonly absent?: readonly (readonly [string, string])[];
  readonly groups: readonly (readonly string[])[];
  readonly name: string;
  readonly play: (org: Org) => Effect.Effect<Subjects>;
  readonly standing?: readonly (readonly [string, string])[];
}

export const T = (issue: Issue) => issues[issue].title;
export const P = (pull: Pull) => pulls[pull].title;
export const url = (pull: Pull) =>
  `https://github.com/${REPO}/pull/${pulls[pull].number}`;

export const ticket = (org: Org, issue: Issue, day = 1) =>
  Effect.as(createIssue(org, issue, "charlie", "maya", { day }), {
    [T(issue)]: `linear:${issues[issue].key}`,
  });

export const pr = (
  org: Org,
  pull: Pull,
  body: string,
  day = 2,
  branch?: string
) =>
  Effect.as(openPull(org, pull, "maya", body, { day }, branch), {
    [P(pull)]: `github:${REPO}/pull/${pulls[pull].number}`,
  });

export const thread = (
  org: Org,
  channel: Say["in"],
  lines: readonly (readonly [Who, string])[],
  day = 3
) =>
  Effect.gen(function* () {
    const [[who, text], ...replies] = lines as [
      [Who, string],
      ...[Who, string][],
    ];
    const root = yield* say(org, who, text, {
      in: channel,
      at: { day, hour: 9 },
    });
    yield* Effect.forEach(replies, ([by, reply], index) =>
      say(org, by, reply, {
        in: channel,
        at: { day, hour: 9, minute: 5 + index },
        thread: root,
      })
    );
    return { root, subjects: { [text]: root.subject } };
  });

export const all = (...parts: readonly Effect.Effect<Subjects>[]) =>
  Effect.map(
    Effect.all(parts),
    (found) => Object.assign({}, ...found) as Subjects
  );
