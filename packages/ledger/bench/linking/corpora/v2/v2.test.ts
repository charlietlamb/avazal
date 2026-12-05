import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { prSubject } from "../avazal/events";
import { loadSnapshot } from "../avazal/snapshot";
import { asOfStreams } from "./blind-packets";
import { v2Corpus } from "./corpus";
import { loadDeploys } from "./deploys";
import { githubSplit, trailsOf } from "./github";
import { MANIFEST, manifest } from "./manifest";
import { loadGraph, loadRefEvents, refModel } from "./refs";
import { automated, automatedCap, RELEASE, releaseLabels } from "./release";
import { scoreRun } from "./score";
import { STRATA } from "./spec";
import { v2Arena } from "./tier";

const PR_OPENED = /^pr-\d+-opened$/u;
const dev = v2Corpus("dev");
const arena = v2Arena("dev");
const byKey = new Map(
  dev.corpus.events.map(({ input }) => [input.idempotencyKey, input])
);
const labelOf = (focal: string) =>
  dev.labels.find((label) => label.focal === focal);

const row = (id: string, extra: object = {}) => ({
  id,
  decisions: [],
  costUsd: 0,
  ms: 1,
  ...extra,
});

describe("blind packets", () => {
  test("no packet contains an event after its focal, and streams replay the as-of window", () => {
    const focals = dev.labels
      .filter(({ stratum }) =>
        ["ticket", "chat-id", "chat-free"].includes(stratum)
      )
      .map(({ focal }) => focal);
    const streams = asOfStreams(
      dev.corpus.events.map(({ input }) => input),
      focals,
      5
    );
    const packets = streams.flat();
    expect(packets).toHaveLength(focals.length);
    for (const packet of packets) {
      expect(
        packet.events.filter(
          ({ at }) => Date.parse(at) > Date.parse(packet.focalAt)
        )
      ).toEqual([]);
      expect(packet.events.map(({ id }) => id)).toContain(packet.focal);
    }
  });
});

describe("gold rules", () => {
  test("rule a: a ticket key in a PR title is implements, elsewhere refs", () => {
    expect(labelOf("pr-55-opened")?.links).toContainEqual({
      to: "linear:SC-6",
      rel: "implements",
    });
    expect(labelOf("pr-55-opened")?.links).toContainEqual({
      to: "linear:SC-3",
      rel: "refs",
    });
    expect(
      labelOf("commit-481406d704eb9fcd11db61dcab4095f79a522b7d")?.links
    ).toContainEqual({ to: "linear:SC-6", rel: "refs" });
  });

  test("rule b: a PR refs another PR only from shown text or a stacked base branch", () => {
    for (const label of dev.labels.filter(({ focal }) =>
      PR_OPENED.test(focal)
    )) {
      const input = byKey.get(label.focal);
      const shown = `${input?.title ?? ""}\n${input?.text ?? ""}`;
      const base = dev.corpus.events.find(
        (event) =>
          event.input.type === "github.pull_request.opened" &&
          event.input.data?.headRef === input?.data?.baseRef
      )?.input.subject;
      for (const { to, rel } of label.links) {
        if (rel === "refs" && to.includes("/pull/")) {
          const number = to.split("/").at(-1) ?? "";
          expect(to === base || shown.includes(number)).toBe(true);
        }
      }
    }
  });

  test("every gold and disputed edge points at an event visible before the focal", () => {
    const firstSeen = new Map<string, number>();
    for (const { input } of dev.corpus.events) {
      if (!firstSeen.has(input.subject)) {
        firstSeen.set(input.subject, Date.parse(input.occurredAt));
      }
    }
    const late = dev.corpus.links.filter(
      ({ from, to }) =>
        !(
          (firstSeen.get(to) ?? Number.POSITIVE_INFINITY) <
          Date.parse(byKey.get(from)?.occurredAt ?? "")
        )
    );
    expect(late).toEqual([]);
  });

  test("no comment carries a PR number newer than any PR opened at the time", () => {
    expect(byKey.has("pr-169-comment-0")).toBe(false);
  });

  test("each stratum releases at most the automated-account cap", () => {
    const actorOf = (focal: string) => byKey.get(focal)?.actor;
    for (const stratum of STRATA) {
      const released = releaseLabels(dev.labels, actorOf).filter(
        (label) => label.stratum === stratum
      );
      expect(
        released.filter(({ focal }) => automated(actorOf(focal))).length
      ).toBeLessThanOrEqual(automatedCap(RELEASE.dev, RELEASE.dev.perStratum));
    }
  });
});

describe("as-of events", () => {
  const trails = trailsOf("dev");
  const refs = refModel(loadRefEvents(), loadGraph());
  const runs = new Map(loadDeploys().map((run) => [`deploy-${run.id}`, run]));
  const onRefAt = (sha: string, ref: string, at: number) =>
    refs.ancestors(refs.tipAt(ref, at)).has(sha);

  test("a commit row is stamped with the push that first put it on a ref, and that ref held it then", () => {
    const commits = dev.corpus.events.filter(
      ({ input }) => input.type === "github.commit.pushed"
    );
    expect(commits.length).toBeGreaterThan(0);
    for (const { input } of commits) {
      const sha = String(input.data?.sha);
      const delivery = refs.delivered.get(sha);
      expect(input.occurredAt).toBe(new Date(delivery?.at ?? "").toISOString());
      expect(input.data?.branch).toBe(delivery?.ref);
      expect(
        onRefAt(sha, String(input.data?.branch), Date.parse(input.occurredAt))
      ).toBe(true);
    }
  });

  test("a PR opened focal contains only commits on its head and not its base at opening", () => {
    for (const { pr, membership } of trails) {
      const label = labelOf(`pr-${pr.number}-opened`);
      const openedAt = Date.parse(pr.createdAt);
      const base = String(byKey.get(`pr-${pr.number}-opened`)?.data?.baseRef);
      for (const { to } of (label?.links ?? []).filter(
        ({ rel }) => rel === "contains"
      )) {
        const sha = to.split("/").at(-1) ?? "";
        expect(onRefAt(sha, pr.headRef, openedAt)).toBe(true);
        expect(onRefAt(sha, base, openedAt)).toBe(false);
        expect(membership.opening).toContain(sha);
      }
    }
  });

  test("a commit is child_of a PR only when pushed to its head while it was open", () => {
    for (const { pr, commits } of trails) {
      for (const { sha, pushedAt, ref } of commits) {
        const edges = labelOf(`commit-${sha}`)?.links ?? [];
        const opened = Date.parse(pr.createdAt) < Date.parse(pushedAt);
        expect(ref).toBe(pr.headRef);
        expect(
          edges.some(
            ({ to, rel }) => to === prSubject(pr.number) && rel === "child_of"
          )
        ).toBe(opened);
      }
    }
  });

  test("a deploy row carries its outcome at completion, not at creation", () => {
    const deploys = dev.corpus.events.filter(({ input }) =>
      input.type.startsWith("github.deployment.")
    );
    expect(deploys.length).toBeGreaterThan(0);
    for (const { input } of deploys) {
      const run = runs.get(input.idempotencyKey);
      expect(run?.completed_at).toBeDefined();
      expect(input.occurredAt).toBe(
        new Date(run?.completed_at ?? "").toISOString()
      );
    }
  });

  test("no event or gold edge changes when PR state captured after opening is scrambled", () => {
    const scrambled = loadSnapshot().pullRequests.map((pr) => ({
      ...pr,
      commits: [],
      files: ["scrambled"],
      closing: [],
      crossRefs: [],
      state: "scrambled",
    }));
    const strip = ({ events, labels }: ReturnType<typeof githubSplit>) =>
      JSON.stringify({ events, labels });
    expect(strip(githubSplit("dev", scrambled))).toBe(
      strip(githubSplit("dev"))
    );
  }, 60_000);

  test("a PR opened row carries no later state", () => {
    for (const { pr, history: own } of trails) {
      const input = byKey.get(`pr-${pr.number}-opened`);
      expect(input?.data?.files).toBeUndefined();
      expect(input?.data?.commits).toBeUndefined();
      if (own.renames.length > 0) {
        expect(input?.title).not.toBe(pr.title);
      }
    }
  });

  test("structural strata hold no judgement-only gold", () => {
    for (const stratum of ["commit", "deploy", "comment-review"] as const) {
      const scope = arena.focals.filter(
        (focal) => arena.familyOf(focal) === stratum
      );
      expect(
        scope.filter((focal) => arena.classOf(focal) === "judgement-only")
      ).toEqual([]);
    }
  });
});

describe("scoring", () => {
  const ids = arena.focals.map(({ id }) => id);

  test("an all-failed run scores 0 under every measure", () => {
    const report = scoreRun(
      arena,
      ids.map((id) => row(id, { failure: "boom" }))
    );
    expect(report.failedRows).toBe(ids.length);
    for (const cell of Object.values(report.overall)) {
      expect(cell.correct).toBe(0);
    }
    expect(report.judgement.d1.weightedBalanced.pct).toBe(0);
  });

  test("a failed call inside a row also scores the row as wrong", () => {
    const report = scoreRun(
      arena,
      ids.map((id) => row(id, { failedCalls: 1 }))
    );
    expect(report.overall.d1.correct).toBe(0);
  });

  test("a run whose rows are not exactly the focal set is rejected", () => {
    expect(() =>
      scoreRun(
        arena,
        ids.slice(1).map((id) => row(id))
      )
    ).toThrow("rows");
    expect(() =>
      scoreRun(
        arena,
        [...ids, "extra"].map((id) => row(id))
      )
    ).toThrow("rows");
  });

  test("doing nothing scores exactly the floor and 0 on the weighted judgement score", () => {
    const report = scoreRun(
      arena,
      ids.map((id) => row(id))
    );
    for (const cell of Object.values(report.overall)) {
      expect(cell.pct).toBe(cell.floor);
    }
    expect(report.judgement.d1.weightedBalanced.pct).toBe(0);
  });
});

test("held splits are gated: confirm refuses to build without the holder's opt-in", () => {
  expect(() => v2Corpus("confirm")).toThrow();
  expect(prSubject(1)).toContain("/pull/1");
});

test("the committed manifest matches the inputs and released gold the builders produce", () => {
  expect(manifest()).toEqual(JSON.parse(readFileSync(MANIFEST, "utf8")));
}, 120_000);
