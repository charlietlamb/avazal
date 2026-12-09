import { describe, expect, test } from "bun:test";
import type { EventView } from "@/ledger/api/contract/event";
import { anchorKind } from "@/ledger/features/chains/chain-anchor";
import {
  autumnChain,
  event,
  HEADS,
  PASSED,
  PR,
  PR_URL,
  pull,
  pushed,
  REPO,
  suites,
} from "@/ledger/features/chains/chain-link-fixtures";
import { chainLinks } from "@/ledger/features/chains/chain-links";

const summary = (items: readonly EventView[]) =>
  chainLinks(items).map(({ label, detail, state }) => [label, detail, state]);

describe("chainLinks", () => {
  test("a merged PR's pushes, checks, merge commit and deploys fold away", () => {
    expect(summary(autumnChain)).toEqual([
      ["AUT-40", "In Progress", "doing"],
      ["# team", "1 message", undefined],
      ["autumn#6864", "Merged", "pr-merged"],
    ]);
    expect(chainLinks(autumnChain)[2]?.url).toBe(PR_URL);
  });

  test("only the latest head's red checks show on the PR", () => {
    const fixed = [
      pull("opened", { headSha: HEADS[0] ?? "", state: "open" }),
      ...suites(HEADS[0], ["failure", "success"]),
      pull("pushed", { headSha: HEADS[1] ?? "" }),
      ...suites(HEADS[1], PASSED),
    ];
    expect(summary(fixed)).toEqual([["autumn#6864", "Open", "pr-open"]]);
    const broken = [...fixed, ...suites(HEADS[1], ["failure", "timed_out"])];
    expect(summary(broken)).toEqual([["autumn#6864", "2 failed", "blocked"]]);
  });

  test("checks on the PR branch name their PR without a known head sha", () => {
    const items = [
      pull("opened", { state: "open" }),
      event("github.check_run.completed", `github:${REPO}/check_run/1`, {
        repo: REPO,
        sha: "ffff000",
        name: "test",
        conclusion: "failure",
        branch: "aut-40",
      }),
    ];
    expect(summary(items)).toEqual([["autumn#6864", "1 failed", "blocked"]]);
  });

  test("a direct push with no PR stays a commit with its branch and checks", () => {
    const sha = "3fa91c2ee";
    expect(
      summary([pushed(sha, "main"), ...suites(sha, PASSED, "main")])
    ).toEqual([["3fa91c2", "main", undefined]]);
    expect(
      summary([pushed(sha, "main"), ...suites(sha, ["failure"], "main")])
    ).toEqual([["3fa91c2", "1 failed", "blocked"]]);
    expect(chainLinks([pushed(sha, "main")])[0]?.url).toBe(
      `https://github.com/${REPO}/commit/${sha}`
    );
  });

  test("re-runs count once on the commit's latest checks", () => {
    const run = (id: number, name: string, conclusion: string) =>
      event("github.check_run.completed", `github:${REPO}/check_run/${id}`, {
        sha: "9c1e7b2aa",
        name,
        conclusion,
      });
    expect(
      summary([
        run(1, "test", "failure"),
        run(2, "lint", "success"),
        run(3, "test", "success"),
      ])
    ).toEqual([["9c1e7b2", undefined, undefined]]);
  });
});

describe("chainLinks state", () => {
  const stateOf = (events: EventView[]) => {
    const [link] = chainLinks(events);
    return [link?.state, link?.detail];
  };

  test("a merged pull request stays merged after a later stateless event", () => {
    expect(
      stateOf([
        event("github.pull_request.opened", PR, { state: "open" }),
        event("github.pull_request.merged", PR, { state: "merged" }),
        event("github.pull_request.edited", PR),
      ])
    ).toEqual(["pr-merged", "Merged"]);
  });

  test("a draft pull request reads as a draft, not open", () => {
    expect(
      stateOf([event("github.pull_request.opened", PR, { draft: true })])
    ).toEqual(["pr-draft", "Draft"]);
  });

  test("an issue closed as not planned says so", () => {
    expect(
      stateOf([
        event("github.issue.opened", "github:acme/app/issues/7"),
        event("github.issue.closed", "github:acme/app/issues/7", {
          stateReason: "not_planned",
        }),
      ])
    ).toEqual(["issue-not-planned", "Not planned"]);
  });

  test("a Linear ticket keeps its latest state", () => {
    expect(
      stateOf([
        event("linear.issue.created", "linear:ENG-1", { state: "Todo" }),
        event("linear.issue.moved", "linear:ENG-1", {
          state: "In Review",
          stateType: "started",
        }),
      ])
    ).toEqual(["doing", "In Review"]);
  });
});

describe("anchorKind", () => {
  test("reads the source from the key", () => {
    expect(anchorKind("avazal#1406", ["linear"])).toBe("github");
    expect(anchorKind("AVA-5", ["github"])).toBe("linear");
    expect(anchorKind("dpl_1", ["vercel"])).toBe("vercel");
  });
});
