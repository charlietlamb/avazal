import { describe, expect, test } from "bun:test";
import { Option, Schema } from "effect";
import { githubEventOf } from "../src/github/github-event";
import { githubMatches } from "../src/github/github-match";
import {
  filtersBranchlessEvents,
  GithubWhen,
  LedgerGithubWhen,
  NEW_GITHUB,
} from "../src/schema/github-when";

const DELIVERY = "6f1c2a52-0b0e-4d6f-9c1a-3a0f5a4d2b11";

const pullEvent = (action: string, type = "User", login = "ada") =>
  githubEventOf(
    "pull_request",
    {
      installation: { id: 7 },
      repository: { id: 42, full_name: "acme/api" },
      sender: { login, type },
      action,
      pull_request: {
        number: 9,
        title: "Fix it",
        html_url: "https://github.com/acme/api/pull/9",
        base: { ref: "main", repo: { id: 42 } },
        head: { repo: { id: 42 } },
      },
    },
    { deliveryId: DELIVERY, ownLogin: Option.none() }
  );

const when = (patch: Partial<GithubWhen>) =>
  Schema.decodeUnknownSync(GithubWhen)({ ...NEW_GITHUB, ...patch });

const only = <A>(...values: [A, ...A[]]) => ({ _tag: "Only", values }) as const;

const fires = (source: GithubWhen, event: Option.Option<unknown>) =>
  Option.exists(event, (read) =>
    githubMatches(source, read as Parameters<typeof githubMatches>[1])
  );

describe("pull request lifecycle", () => {
  test.each([
    ["reopened", "reopened"],
    ["converted_to_draft", "drafted"],
    ["ready_for_review", "ready"],
  ] as const)("%s reads as %s", (action, expected) => {
    expect(Option.map(pullEvent(action), ({ event }) => event)).toEqual(
      Option.some(expected)
    );
  });

  test("a reopened-only trigger fires on a reopen", () => {
    const source = when({ pullRequests: only("reopened") });
    expect(fires(source, pullEvent("reopened"))).toBe(true);
    expect(fires(source, pullEvent("opened"))).toBe(false);
  });
});

describe("bot senders", () => {
  test("another bot's event fires nothing by default", () => {
    expect(fires(NEW_GITHUB, pullEvent("opened", "Bot", "ci[bot]"))).toBe(
      false
    );
  });

  test("a trigger that opts in to bots fires on them", () => {
    const source = when({ bots: true });
    expect(fires(source, pullEvent("opened", "Bot", "dependabot[bot]"))).toBe(
      true
    );
  });

  test("people still fire", () => {
    expect(fires(NEW_GITHUB, pullEvent("opened"))).toBe(true);
  });
});

describe("ledger sources", () => {
  const ledger = (patch: object) =>
    Schema.decodeUnknownSync(LedgerGithubWhen)({ ...NEW_GITHUB, ...patch });

  test("a deploy-only source decodes", () => {
    expect(
      ledger({ pullRequests: undefined, deployments: only("production") })
        .deployments
    ).toEqual(only("production"));
  });

  test("a source with no event family is refused", () => {
    expect(() => ledger({ pullRequests: undefined })).toThrow(
      "Pick a GitHub event."
    );
  });

  test("a blank chain label is refused", () => {
    expect(() => ledger({ chain: { linearLabels: only(" ") } })).toThrow();
  });

  test("a workspace source has no deploys or chain", () => {
    expect(() =>
      when({
        pullRequests: undefined,
        deployments: only("production"),
      } as Partial<GithubWhen>)
    ).toThrow("Pick a GitHub event.");
  });
});

describe("branch filters", () => {
  test.each([
    [{ issues: only("opened") }, true],
    [{ pullRequests: only("commented") }, true],
    [{ pullRequests: only("opened", "commented") }, true],
    [{ pullRequests: only("opened") }, false],
  ])("%j on main is flagged %p", (patch, flagged) => {
    expect(
      filtersBranchlessEvents(
        when({ ...patch, branches: only("main") } as Partial<GithubWhen>)
      )
    ).toBe(flagged);
  });

  test("any branch never flags", () => {
    expect(filtersBranchlessEvents(when({ issues: only("opened") }))).toBe(
      false
    );
  });
});
