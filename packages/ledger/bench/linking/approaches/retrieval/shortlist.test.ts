import { expect, test } from "bun:test";
import { Effect } from "effect";
import type { LinkInput } from "../../../../src/links/link-input";
import { decideWithRetrieval } from "./approach";
import { graphLists } from "./graph";
import { bm25, rrf } from "./rank";
import { rerank } from "./rerank";
import { rewriteFromThread } from "./rewrite";
import { shortlist, snapshotOf, variants } from "./shortlist";

const event = (
  seq: number,
  subject: string,
  patch: Partial<LinkInput> = {}
): LinkInput => ({
  organizationId: "org",
  id: `evt-${seq}`,
  seq,
  occurredAt: new Date(Date.UTC(2026, 0, 1, seq)).toISOString(),
  title: "",
  type: "fixture",
  subject,
  ...patch,
});

const options = { k: 5, rrfConstant: 60, lookbackDays: 7 };
const pull = (n: number) => `github:acme/app/pull/${n}`;
const root = "slack:T/C/root";

test("as-of cards exclude future versions, later sequence, and other organizations", () => {
  const anchor = event(1, pull(11), { title: "cursor movement" });
  const parent = event(2, root, { text: "earlier #11" });
  const focal = event(3, "slack:T/C/reply", {
    data: { ts: "reply", threadTs: "root" },
    text: "cursor movement",
  });
  const inputs = [
    anchor,
    parent,
    focal,
    event(4, pull(11), { text: "secret edit" }),
    event(5, pull(12), { occurredAt: focal.occurredAt }),
    event(6, pull(13), { occurredAt: anchor.occurredAt }),
    event(0, pull(14), { organizationId: "other" }),
    event(0, pull(15), { occurredAt: new Date("2026-02-01").toISOString() }),
  ];
  const snapshot = snapshotOf(focal, inputs);
  expect(snapshot.anchors.map(({ subject, text }) => [subject, text])).toEqual([
    [pull(11), "cursor movement"],
  ]);
  expect(snapshot.conversation.map(({ id }) => id)).toEqual([
    focal.id,
    parent.id,
  ]);
  expect(shortlist(snapshot, variants.bm25, options, new Map())).toEqual([
    pull(11),
  ]);
});

test("deploy retrieves only PRs merged in its repo at the focal event", () => {
  const merge = event(1, pull(11), { type: "github.pull_request.merged" });
  const unmerged = event(2, pull(12));
  const otherRepo = event(3, "github:acme/other/pull/13", {
    data: { merged: true },
  });
  const deploy = event(4, "github:acme/app/deployments/1");
  const laterMerge = event(5, pull(12), { data: { merged: true } });
  expect(
    snapshotOf(deploy, [
      merge,
      unmerged,
      otherRepo,
      deploy,
      laterMerge,
    ]).anchors.map(({ subject }) => subject)
  ).toEqual([pull(11)]);
});

test("BM25 rewards rare terms and RRF counts only one vote per list", () => {
  expect(
    bm25(
      "cursor export",
      new Map([
        ["a", "export export status"],
        ["b", "cursor export status"],
        ["c", "export badge"],
      ])
    )[0]
  ).toBe("b");
  expect(
    rrf(60, [
      ["a", "a", "b"],
      ["b", "c"],
    ])
  ).toEqual(["b", "a", "c"]);
});

test("graph expands from visible shipped PRs, actors, and siblings only", () => {
  const first = event(1, pull(11), {
    actor: "gh1",
    data: { merged: true, mergeCommitSha: "one" },
  });
  const second = event(2, pull(12), { data: { merged: true } });
  const third = event(3, "linear:APP-21", { actor: "gh1" });
  const deploy = event(4, "github:acme/app/deployments/1", {
    data: { sha: "one" },
  });
  const focal = event(5, root, { actor: "sl1" });
  const snapshot = snapshotOf(focal, [first, second, third, deploy, focal]);
  const { events, conversation, anchors } = snapshot;
  const lists = graphLists(
    focal,
    events,
    conversation,
    anchors,
    [pull(11)],
    24,
    {
      person: () => "verified",
      members: () => [pull(11), pull(12), pull(99)],
    }
  );
  expect(lists).toEqual([
    [third.subject, first.subject],
    [first.subject, second.subject],
    [second.subject],
  ]);
  expect(graphLists(focal, events, conversation, anchors, [], 0, {})).toEqual([
    [],
    [],
    [],
  ]);
});

test("listwise Choice ranks its prefix and preserves input for none or partial results", async () => {
  const targets = [11, 12, 13, 14].map(pull);
  const focal = event(8, root);
  const snapshot = snapshotOf(
    focal,
    targets.map((target, i) => event(i + 1, target))
  );
  const ask = (none: number) => () =>
    Effect.succeed({
      "rerank/c1": 0.1,
      "rerank/c2": 0.6,
      "rerank/c3": 0.2,
      "rerank/none": none,
    });
  const run = (choice: Parameters<typeof rerank<never, never>>[3]) =>
    Effect.runPromise(rerank(snapshot, targets, 3, choice));
  expect(await run(ask(0.1))).toEqual([pull(12), pull(13), pull(11), pull(14)]);
  expect(await run(ask(0.7))).toEqual(targets);
  expect(await run(() => Effect.succeed({ "rerank/c2": 1 }))).toEqual(targets);
});

test("the baseline judge receives only ranked as-of candidates", async () => {
  const focal = event(3, root, { text: "cursor restoration" });
  const before = event(1, pull(11), { title: "cursor" });
  const exact = event(2, pull(12), { title: "cursor restoration" });
  const future = event(4, pull(13), { title: exact.title });
  const targets = await Effect.runPromise(
    decideWithRetrieval(
      focal,
      { events: [before, exact, future], members: [] },
      { ...options, variant: "bm25", vectors: new Map() },
      (ranked) => Effect.succeed(ranked)
    )
  );
  expect(targets).toEqual([exact.subject, before.subject]);
});

test("context rewriting chooses only an as-of focal-plus-thread prefix", async () => {
  const parent = event(1, root, { text: "restore the cursor" });
  const reply = (seq: number, text: string) =>
    event(seq, `slack:T/C/reply-${seq}`, {
      data: { ts: `reply-${seq}`, threadTs: "root" },
      text,
    });
  const focal = reply(2, "that fix");
  const snapshot = snapshotOf(focal, [parent, reply(3, "future edit")]);
  const rewrite = (answers: Readonly<Record<string, number>>) =>
    Effect.runPromise(
      rewriteFromThread(snapshot, () => Effect.succeed(answers))
    );
  expect(await rewrite({ "rewrite/q0": 0.1, "rewrite/q1": 0.9 })).toBe(
    "that fix\nrestore the cursor"
  );
  expect(await rewrite({ "rewrite/q1": 1 })).toBe("that fix");
});

test("a wider Choice prefix can promote a target outside the first ten", async () => {
  const targets = Array.from({ length: 31 }, (_, i) => pull(i + 1));
  const snapshot = snapshotOf(
    event(32, root),
    targets.map((target, i) => event(i + 1, target))
  );
  const ranked = await Effect.runPromise(
    rerank(snapshot, targets, 30, () =>
      Effect.succeed({
        ...Object.fromEntries(
          targets
            .slice(0, 30)
            .map((_, i) => [`rerank/c${i + 1}`, i === 29 ? 1 : 0])
        ),
        "rerank/none": 0,
      })
    )
  );
  expect(ranked[0]).toBe(pull(30));
  expect(ranked.at(-1)).toBe(pull(31));
});
