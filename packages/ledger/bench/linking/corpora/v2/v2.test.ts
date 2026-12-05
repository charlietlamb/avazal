import { describe, expect, test } from "bun:test";
import { prSubject } from "../avazal/events";
import { asOfStreams } from "./blind-packets";
import { v2Corpus } from "./corpus";
import { trailsOf } from "./github";
import { loadHistory } from "./history";
import type { Label } from "./label";
import { automated, RELEASE, releaseLabels } from "./release";
import { applyReview, type Blind } from "./review";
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

describe("review", () => {
  const label: Label = {
    focal: "slack-1",
    stratum: "chat-free",
    cluster: "c",
    verdict: "link",
    links: [
      { to: "github:x/pull/1", rel: "discusses" },
      { to: "github:x/pull/2", rel: "discusses" },
    ],
    source: "generator",
    confidence: 0.8,
    status: "gold",
  };
  const blind = (targets: Blind["targets"]): Blind => ({
    focal: "slack-1",
    verdict: "link",
    targets,
    model: "m",
  });
  const visible = () => true;

  test("duplicate blind targets do not count as agreement", () => {
    const [out] = applyReview(
      [label],
      [
        [
          blind([
            { to: "github:x/pull/1", rel: "discusses" },
            { to: "github:x/pull/1", rel: "discusses" },
          ]),
        ],
      ],
      [],
      visible
    );
    expect(out?.status).toBe("disputed");
  });

  test("a generator label missing a family's blind label is not gold", () => {
    const [out] = applyReview([label], [[blind(label.links)], []], [], visible);
    expect(out?.status).toBe("disputed");
  });

  test("agreement needs the exact relation", () => {
    const [out] = applyReview(
      [label],
      [
        [
          blind([
            { to: "github:x/pull/1", rel: "touches" },
            { to: "github:x/pull/2", rel: "touches" },
          ]),
        ],
      ],
      [],
      visible
    );
    expect(out?.status).toBe("disputed");
  });

  test("a PR focal is judged on its ticket edges only", () => {
    const pr: Label = {
      ...label,
      focal: "pr-7-opened",
      stratum: "pr-free",
      links: [
        { to: "github:x/commit/a", rel: "contains" },
        { to: "linear:AVZ-1", rel: "implements" },
      ],
    };
    const agreed = applyReview(
      [pr],
      [
        [
          {
            ...blind([{ to: "linear:AVZ-1", rel: "implements" }]),
            focal: "pr-7-opened",
          },
        ],
      ],
      [],
      visible
    );
    const disagreed = applyReview(
      [pr],
      [[{ ...blind([]), verdict: "none", focal: "pr-7-opened" }]],
      [],
      visible
    );
    expect(agreed[0]?.status).toBe("gold");
    expect(disagreed[0]?.status).toBe("disputed");
  });

  test("adjudication rejects a target not visible as of the focal", () => {
    expect(() =>
      applyReview(
        [label],
        [],
        [
          {
            focal: "slack-1",
            verdict: "link",
            links: [{ to: "github:x/pull/9", rel: "discusses" }],
            by: "charlie",
          },
        ],
        (target) => target !== "github:x/pull/9"
      )
    ).toThrow("not visible");
  });

  test("adjudication rejects a verdict that disagrees with its links", () => {
    const decide = (verdict: "link" | "none", links: Label["links"]) => () =>
      applyReview(
        [label],
        [],
        [{ focal: "slack-1", verdict, links, by: "c" }],
        visible
      );
    expect(decide("link", [])).toThrow("verdict link with 0 links");
    expect(
      decide("none", [{ to: "github:x/pull/1", rel: "discusses" }])
    ).toThrow("verdict none with 1 links");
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
      ).toBeLessThanOrEqual(RELEASE.automatedCap);
    }
  });
});

describe("as-of events", () => {
  const history = loadHistory();
  const trails = trailsOf("dev");
  const pushOf = new Map(
    [...history.values()].flatMap(({ pushes }) =>
      pushes.map((push) => [push.sha, push] as const)
    )
  );

  test("a commit row is stamped with the push that delivered it and carries its ref", () => {
    const commits = dev.corpus.events.filter(
      ({ input }) => input.type === "github.commit.pushed"
    );
    expect(commits.length).toBeGreaterThan(0);
    for (const { input } of commits) {
      const push = pushOf.get(String(input.data?.sha));
      expect(push).toBeDefined();
      expect(input.occurredAt).toBe(new Date(push?.at ?? "").toISOString());
      expect(input.data?.branch).toBe(push?.ref);
    }
  });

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

  test("a PR opened focal contains only commits pushed before it", () => {
    for (const { focal, links } of dev.labels.filter(({ focal: key }) =>
      PR_OPENED.test(key)
    )) {
      const openedAt = Date.parse(byKey.get(focal)?.occurredAt ?? "");
      for (const { to } of links.filter(({ rel }) => rel === "contains")) {
        const sha = to.split("/").at(-1) ?? "";
        expect(Date.parse(pushOf.get(sha)?.at ?? "")).toBeLessThanOrEqual(
          openedAt
        );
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
