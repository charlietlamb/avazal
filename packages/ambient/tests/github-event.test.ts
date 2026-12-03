import { describe, expect, test } from "bun:test";
import { GithubRepositoryId } from "@avazal/schema/ambient/triggers/github-when";
import { Option } from "effect";
import { githubEventOf } from "../src/domain/triggers/github-event";

const DELIVERY = "6f1c2a52-0b0e-4d6f-9c1a-3a0f5a4d2b11";

const envelope = (type = "User", login = "ada") => ({
  installation: { id: 7 },
  repository: { id: 42, full_name: "acme/api" },
  sender: { login, type },
});

const pull = (
  extra: { merged?: boolean; draft?: boolean; headRepo?: number | null } = {}
) => ({
  number: 9,
  title: "Fix it",
  html_url: "https://github.com/acme/api/pull/9",
  base: { ref: "main", repo: { id: 42 } },
  head: {
    repo: extra.headRepo === null ? null : { id: extra.headRepo ?? 42 },
  },
  ...(extra.merged === undefined ? {} : { merged: extra.merged }),
  ...(extra.draft === undefined ? {} : { draft: extra.draft }),
});

const issue = (extra = {}) => ({
  number: 3,
  title: "Broken",
  html_url: "https://github.com/acme/api/issues/3",
  ...extra,
});

const read = (
  name: string,
  payload: unknown,
  ownLogin: Option.Option<string> = Option.none()
) => githubEventOf(name, payload, { deliveryId: DELIVERY, ownLogin });

const kindOf = (name: string, payload: unknown) =>
  Option.map(read(name, payload), ({ family, event }) => `${family}:${event}`);

describe("githubEventOf pull requests", () => {
  const cases: readonly (readonly [string, boolean | undefined, string])[] = [
    ["opened", undefined, "opened"],
    ["synchronize", undefined, "pushed"],
    ["ready_for_review", undefined, "ready"],
    ["review_requested", undefined, "review_requested"],
    ["closed", true, "merged"],
    ["closed", false, "closed"],
    ["closed", undefined, "closed"],
  ];
  for (const [action, merged, expected] of cases) {
    test(`${action} merged=${merged} is ${expected}`, () => {
      expect(
        kindOf("pull_request", {
          ...envelope(),
          action,
          pull_request: pull({ merged }),
        })
      ).toEqual(Option.some(`pullRequests:${expected}`));
    });
  }

  test("unmapped actions are ignored", () => {
    for (const action of ["labeled", "constructor"]) {
      expect(
        kindOf("pull_request", {
          ...envelope(),
          action,
          pull_request: pull(),
        })
      ).toEqual(Option.none());
    }
  });

  test("carries the identifying fields", () => {
    const event = read("pull_request", {
      ...envelope(),
      action: "opened",
      pull_request: pull(),
    });
    expect(Option.getOrThrow(event)).toEqual({
      family: "pullRequests",
      event: "opened",
      deliveryId: DELIVERY,
      installationId: "7",
      repositoryId: GithubRepositoryId.make("42"),
      repositoryName: "acme/api",
      branch: "main",
      number: 9,
      title: "Fix it",
      url: "https://github.com/acme/api/pull/9",
      actor: { login: "ada", type: "User" },
      draft: false,
      external: false,
    });
  });
});

describe("githubEventOf reviews", () => {
  const review = (action: string, state: string) => ({
    ...envelope(),
    action,
    review: { state },
    pull_request: pull(),
  });

  const states = [
    ["approved", "approved"],
    ["APPROVED", "approved"],
    ["changes_requested", "changes_requested"],
    ["commented", "commented"],
  ] as const;
  for (const [state, expected] of states) {
    test(`${state} is ${expected}`, () => {
      expect(kindOf("pull_request_review", review("submitted", state))).toEqual(
        Option.some(`pullRequests:${expected}`)
      );
    });
  }

  test("dismissed state and edited action are ignored", () => {
    expect(
      kindOf("pull_request_review", review("submitted", "dismissed"))
    ).toEqual(Option.none());
    expect(kindOf("pull_request_review", review("edited", "approved"))).toEqual(
      Option.none()
    );
  });

  test("keeps the base branch", () => {
    expect(
      Option.getOrThrow(
        read("pull_request_review", review("submitted", "approved"))
      ).branch
    ).toBe("main");
  });
});

describe("githubEventOf issues and comments", () => {
  for (const action of [
    "opened",
    "labeled",
    "assigned",
    "closed",
    "reopened",
  ]) {
    test(`issues ${action}`, () => {
      expect(
        kindOf("issues", { ...envelope(), action, issue: issue() })
      ).toEqual(Option.some(`issues:${action}`));
    });
  }

  test("other issue actions are ignored", () => {
    expect(
      kindOf("issues", { ...envelope(), action: "edited", issue: issue() })
    ).toEqual(Option.none());
  });

  test("a comment on an issue is an issue comment with no branch", () => {
    const event = read("issue_comment", {
      ...envelope(),
      action: "created",
      issue: issue(),
    });
    expect(Option.getOrThrow(event)).toMatchObject({
      family: "issues",
      event: "commented",
      branch: null,
    });
  });

  test("a comment on a pull request is a pull request comment", () => {
    const event = read("issue_comment", {
      ...envelope(),
      action: "created",
      issue: issue({ pull_request: { url: "https://api.github.com/x" } }),
    });
    expect(Option.getOrThrow(event)).toMatchObject({
      family: "pullRequests",
      event: "commented",
      branch: null,
    });
  });

  test("edited comments are ignored", () => {
    expect(
      kindOf("issue_comment", {
        ...envelope(),
        action: "edited",
        issue: issue(),
      })
    ).toEqual(Option.none());
  });
});

describe("githubEventOf filters", () => {
  test("bots fire like people", () => {
    expect(
      kindOf("pull_request", {
        ...envelope("Bot", "dependabot[bot]"),
        action: "opened",
        pull_request: pull(),
      })
    ).toEqual(Option.some("pullRequests:opened"));
  });

  test("our own app is dropped", () => {
    expect(
      Option.isNone(
        read(
          "pull_request",
          {
            ...envelope("Bot", "avazal[bot]"),
            action: "opened",
            pull_request: pull(),
          },
          Option.some("avazal[bot]")
        )
      )
    ).toBe(true);
  });

  test("draft and fork pull requests are flagged", () => {
    const flags = (extra: Parameters<typeof pull>[0]) =>
      Option.getOrThrow(
        read("pull_request", {
          ...envelope(),
          action: "opened",
          pull_request: pull(extra),
        })
      );
    expect(flags({ draft: true })).toMatchObject({
      draft: true,
      external: false,
    });
    expect(flags({ headRepo: 99 })).toMatchObject({
      draft: false,
      external: true,
    });
    expect(flags({ headRepo: null })).toMatchObject({ external: true });
  });

  test("unknown events and malformed payloads are ignored", () => {
    expect(kindOf("push", envelope())).toEqual(Option.none());
    expect(kindOf("pull_request", { action: "opened" })).toEqual(Option.none());
    expect(kindOf("constructor", envelope())).toEqual(Option.none());
  });
});
