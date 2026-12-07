import { expect, test } from "bun:test";
import type { EventView } from "@/ledger/api/contract/event";
import {
  pullRequestStatus,
  pushedCommits,
  withoutMergeCommits,
} from "@/ledger/features/timeline/pull-request-history";

const SHA = "8f675d1a2b3c4d5e6f708192a3b4c5d6e7f80912";

let seq = 0;
const pull = (
  kind: string,
  minute: number,
  data: Record<string, unknown> = {},
  subject = "github:pr/acme/app/7"
) => {
  seq += 1;
  return {
    id: `evt_${kind}${seq}`,
    seq,
    type: kind.includes(".") ? kind : `github.pull_request.${kind}`,
    subject,
    title: "Fix the footer",
    occurredAt: `2026-12-06T10:${String(minute).padStart(2, "0")}:00Z`,
    refs: [],
    data,
  } as unknown as EventView;
};

test("the card shows the pull request's latest state, not the opened snapshot", () => {
  const opened = pull("opened", 1, { state: "open" });
  expect(pullRequestStatus(opened, [opened])).toBe("open");
  expect(
    pullRequestStatus(opened, [opened, pull("merged", 9, { state: "merged" })])
  ).toBe("merged");
  expect(pullRequestStatus(opened, [opened, pull("closed", 9)])).toBe("closed");
});

test("a draft reads as draft until it is marked ready", () => {
  const opened = pull("opened", 1, { state: "open", draft: true });
  expect(pullRequestStatus(opened, [opened])).toBe("draft");
  expect(
    pullRequestStatus(opened, [opened, pull("ready", 4, { draft: false })])
  ).toBe("open");
});

test("the latest state comes from time, not list order", () => {
  const opened = pull("opened", 1, { state: "open" });
  const merged = pull("merged", 9, { state: "merged" });
  expect(pullRequestStatus(opened, [merged, opened])).toBe("merged");
});

test("a reopened pull request reads as open again", () => {
  const opened = pull("opened", 1, { state: "open" });
  const closed = pull("closed", 4, { state: "closed" });
  const reopened = pull("reopened", 7, { state: "open" });
  expect(pullRequestStatus(opened, [opened, closed, reopened])).toBe("open");
});

test("a later event without a state keeps the last known state", () => {
  const opened = pull("opened", 1, { state: "open" });
  const merged = pull("merged", 4, { state: "merged" });
  const commented = pull("commented", 7);
  expect(pullRequestStatus(opened, [opened, merged, commented])).toBe("merged");
});

test("timestamps in different offsets order by instant", () => {
  const opened = pull("opened", 1, { state: "open" });
  const merged = {
    ...pull("merged", 0, { state: "merged" }),
    occurredAt: "2026-12-06T12:30:00+02:00",
  } as EventView;
  const closed = {
    ...pull("closed", 0, { state: "closed" }),
    occurredAt: "2026-12-06T10:40:00.000Z",
  } as EventView;
  expect(pullRequestStatus(opened, [opened, merged, closed])).toBe("closed");
});

test("another pull request's events never change this card", () => {
  const opened = pull("opened", 1, { state: "open" });
  const other = pull("merged", 9, {}, "github:pr/acme/app/8");
  expect(pullRequestStatus(opened, [opened, other])).toBe("open");
});

test("a push counts the commits added since the previous event", () => {
  const opened = pull("opened", 1, { commits: 3 });
  const first = pull("pushed", 5, { commits: 5 });
  const second = pull("pushed", 8, { commits: 6 });
  const events = [opened, first, second];
  expect(pushedCommits(first, events)).toBe(2);
  expect(pushedCommits(second, events)).toBe(1);
});

test("a push without a known count, or a force push, has no count", () => {
  const lone = pull("pushed", 5, { commits: 5 });
  expect(pushedCommits(lone, [lone])).toBeUndefined();
  const opened = pull("opened", 1, { commits: 4 });
  const forced = pull("pushed", 5, { commits: 2 });
  expect(pushedCommits(forced, [opened, forced])).toBeUndefined();
  const missing = pull("pushed", 6);
  expect(pushedCommits(missing, [opened, missing])).toBeUndefined();
});

test("the merge commit's push folds into the merged row", () => {
  const merged = pull("merged", 9, { mergeCommitSha: SHA, base: "main" });
  const mergeCommit = pull(
    "github.commit.pushed",
    10,
    { sha: SHA, branch: "main" },
    `github:acme/app/commit/${SHA}`
  );
  const otherCommit = pull(
    "github.commit.pushed",
    11,
    { sha: "1234567", branch: "main" },
    "github:acme/app/commit/1234567"
  );
  expect(withoutMergeCommits([merged, mergeCommit, otherCommit])).toEqual([
    merged,
    otherCommit,
  ]);
  expect(withoutMergeCommits([mergeCommit])).toEqual([mergeCommit]);
});

test("a fast-forward keeps the push to the feature branch", () => {
  const merged = pull("merged", 9, { mergeCommitSha: SHA, base: "main" });
  const featurePush = pull(
    "github.commit.pushed",
    5,
    { sha: SHA, branch: "fix-footer" },
    `github:acme/app/commit/${SHA}`
  );
  expect(withoutMergeCommits([featurePush, merged])).toEqual([
    featurePush,
    merged,
  ]);
});
