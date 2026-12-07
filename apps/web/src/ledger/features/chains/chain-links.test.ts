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
    expect(links.map(({ label, detail }) => [label, detail])).toEqual([
      ["Checks on 02f29da", "1 failed"],
      ["Checks on e088093", "2 runs"],
    ]);
  });
});

describe("anchorKind", () => {
  test("reads the source from the key", () => {
    expect(anchorKind("avazal#1406", ["linear"])).toBe("github");
    expect(anchorKind("AVA-5", ["github"])).toBe("linear");
    expect(anchorKind("dpl_1", ["vercel"])).toBe("vercel");
  });
});
