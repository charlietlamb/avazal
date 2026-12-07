import { describe, expect, test } from "bun:test";
import type { EventView } from "@/ledger/api/contract/event";
import { anchorKind } from "@/ledger/features/chains/chain-anchor";
import { chainLinks } from "@/ledger/features/chains/chain-links";

const event = (
  type: string,
  subject: string,
  data: EventView["data"] = {}
): EventView => ({
  id: `evt_${type}_${subject}`,
  seq: 1,
  organizationId: "org",
  sourceId: "src",
  type,
  subject,
  title: "Title",
  occurredAt: "2026-12-01T10:00:00Z",
  receivedAt: "2026-12-01T10:00:00Z",
  timeSource: "provided",
  refs: [],
  data,
});

const PR = "github:acme/app/pull/1402";

describe("chainLinks", () => {
  test("names each source once with its latest state", () => {
    const links = chainLinks([
      event("linear.issue.created", "linear:ENG-1", { state: "Todo" }),
      event("github.pull_request.opened", PR),
      event("github.commit.pushed", "github:acme/app/commit/4c1e9a2ffff", {
        branch: "chain-heads",
      }),
      event("slack.message.posted", "slack:T1/C1/1", { channelName: "eng" }),
      event("slack.message.posted", "slack:T1/C1/2", { channelName: "eng" }),
      event("linear.issue.moved", "linear:ENG-1", { state: "Canceled" }),
      event("github.pull_request.closed", PR),
    ]);
    expect(
      links.map(({ kind, label, detail }) => [kind, label, detail])
    ).toEqual([
      ["linear", "ENG-1", "Canceled"],
      ["github", "app#1402", "Closed"],
      ["github", "4c1e9a2", "chain-heads"],
      ["slack", "# eng", "2 messages"],
    ]);
  });

  test("lists every check suite on a commit as one link, failures first", () => {
    const suite = (id: number, sha: string, conclusion: string) =>
      event("github.check_suite.completed", `github:acme/app/checks/${id}`, {
        sha,
        conclusion,
      });
    const links = chainLinks([
      suite(1, "02f29da7c4", "success"),
      suite(2, "02f29da7c4", "failure"),
      suite(3, "02f29da7c4", "skipped"),
      suite(4, "e088093b5d", "success"),
      suite(5, "e088093b5d", "success"),
    ]);
    expect(
      links.map(({ label, detail, state }) => [label, detail, state])
    ).toEqual([
      ["02f29da", "1 failed", "blocked"],
      ["e088093", "2 passed", "done"],
    ]);
  });

  test("check runs name the commit's checks and re-runs count once", () => {
    const run = (id: number, name: string, conclusion: string) =>
      event("github.check_run.completed", `github:acme/app/check_run/${id}`, {
        sha: "9c1e7b2aa",
        name,
        conclusion,
      });
    const links = chainLinks([
      event("github.check_suite.completed", "github:acme/app/check_suite/1", {
        sha: "9c1e7b2aa",
        conclusion: "failure",
      }),
      run(1, "test", "failure"),
      run(2, "lint", "success"),
      run(3, "test", "success"),
    ]);
    expect(
      links.map(({ label, detail, state }) => [label, detail, state])
    ).toEqual([["9c1e7b2", "2 passed", "done"]]);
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

  test("a Linear ticket carries its state type's icon", () => {
    expect(
      stateOf([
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
