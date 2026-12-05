import { describe, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { CONFIRM_OPT_IN, confirmOptedIn } from "../../confirm/opt-in";
import { prSubject } from "../avazal/events";
import { loadSnapshot } from "../avazal/snapshot";
import { asOfStreams } from "./blind-packets";
import { v2Corpus } from "./corpus";
import { loadDeploys } from "./deploys";
import { githubSplit, lifecycleEvents, type Trail, trailsOf } from "./github";
import {
  HELD_REBUILD_OPT_IN,
  heldPresent,
  heldRebuildOptedIn,
  MANIFEST,
  openHeld,
  sha256,
  verifyHeld,
} from "./held";
import { loadHistory, type PrHistory, titleAt } from "./history";
import {
  committedManifest,
  HELD_FLAG,
  heldManifest,
  nextManifest,
} from "./manifest";
import { memberships } from "./membership";
import { inOrder, loadGraph, loadRefEvents, refModel } from "./refs";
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

const LATER = "2027-01-01T00:00:00Z";
const emptyHistory = (number: number): PrHistory => ({
  number,
  renames: [],
  comments: [],
});

const rewrittenAfter = (trail: Trail, time: number): Trail => {
  const { pr, history, commits } = trail;
  const later = (iso: string | null) => iso !== null && Date.parse(iso) > time;
  const rewritten = {
    ...pr,
    title: `rewritten title of ${pr.number}`,
    body: "rewritten body",
    baseRef: "rewritten-base",
    mergedAt: later(pr.mergedAt) ? LATER : pr.mergedAt,
    closedAt: later(pr.closedAt) ? LATER : pr.closedAt,
    mergeCommit: later(pr.mergedAt) ? "f".repeat(40) : pr.mergeCommit,
    state: "rewritten",
    comments: pr.comments.filter(({ createdAt }) => !later(createdAt)),
    commits: [],
    files: ["rewritten"],
    closing: [],
    crossRefs: [],
  };
  if (later(pr.createdAt)) {
    return {
      ...trail,
      pr: { ...rewritten, headRef: `rewritten/head-${pr.number}` },
      history: { ...emptyHistory(pr.number), body: "rewritten body" },
      commits: [],
      deploys: [],
      reviews: [],
    };
  }
  const next = history.renames.findIndex(({ at }) => time < Date.parse(at));
  return {
    ...trail,
    pr: rewritten,
    history: {
      ...history,
      renames:
        next === -1
          ? [...history.renames, { at: LATER, from: pr.title }]
          : history.renames.map((rename, index) =>
              index > next ? { ...rename, from: "rewritten title" } : rename
            ),
      openingBase: history.openingBase ?? pr.baseRef,
      body: history.body === undefined ? pr.body : history.body,
    },
    commits: [
      ...commits.filter(({ pushedAt }) => !later(pushedAt)),
      {
        sha: "e".repeat(40),
        message: "rewritten",
        authorName: "rewritten",
        pushedAt: LATER,
        ref: pr.headRef,
        whileOpen: true,
      },
    ],
    deploys: [],
    reviews: [],
  };
};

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

  test("rule b: a PR refs another PR only from its opening text or a stacked base branch", () => {
    const trails = trailsOf("dev");
    const byNumber = new Map(trails.map((trail) => [trail.pr.number, trail]));
    const openingText = new Map<string, string>(
      trails.map((trail) => {
        const { pr } = lifecycleEvents(trail, byNumber);
        return [`pr-${pr.number}-opened`, `${pr.title}\n${pr.body}`];
      })
    );
    for (const label of dev.labels.filter(({ focal }) =>
      PR_OPENED.test(focal)
    )) {
      const input = byKey.get(label.focal);
      const shown = openingText.get(label.focal) ?? "";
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

  test("rule b: an opening whose reference to another PR is masked keeps the link to that PR", () => {
    const input = byKey.get("pr-47-opened");
    const shown = `${input?.title ?? ""}\n${input?.text ?? ""}`;
    expect(shown).toContain("Supersedes the earlier PR");
    expect(shown).not.toContain("#46");
    expect(labelOf("pr-47-opened")?.stratum).toBe("pr-free");
    expect(labelOf("pr-47-opened")?.links).toContainEqual({
      to: prSubject(46),
      rel: "refs",
    });
    const trails = trailsOf("dev");
    const byNumber = new Map(trails.map((trail) => [trail.pr.number, trail]));
    const masked = trails.filter((trail) => {
      const { pr, shown: opening } = lifecycleEvents(trail, byNumber);
      return opening !== pr && labelOf(`pr-${pr.number}-opened`);
    });
    expect(masked.length).toBeGreaterThan(0);
    for (const { pr } of masked) {
      const row = byKey.get(`pr-${pr.number}-opened`);
      const text = `${row?.title ?? ""}\n${row?.text ?? ""}`;
      expect(
        (labelOf(`pr-${pr.number}-opened`)?.links ?? []).some(
          ({ to, rel }) =>
            rel === "refs" &&
            to.includes("/pull/") &&
            !text.includes(`#${to.split("/").at(-1)}`)
        )
      ).toBe(true);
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

  test("no event or gold edge changes when every PR is renamed, re-based, edited and rewritten after the corpus ends", () => {
    const snapshot = loadSnapshot().pullRequests;
    const histories = loadHistory();
    const later = new Map(
      snapshot.map((pr) => {
        const own = histories.get(pr.number) ?? emptyHistory(pr.number);
        return [
          pr.number,
          {
            ...own,
            renames: [...own.renames, { at: LATER, from: pr.title }],
            openingBase: own.openingBase ?? pr.baseRef,
            body: own.body === undefined ? pr.body : own.body,
          },
        ] as const;
      })
    );
    const scrambled = snapshot.map((pr) => ({
      ...pr,
      title: `scrambled title of ${pr.number}`,
      body: "scrambled body",
      baseRef: "scrambled-base",
      commits: [],
      files: ["scrambled"],
      closing: [],
      crossRefs: [],
      state: "scrambled",
    }));
    const strip = ({ events, labels }: ReturnType<typeof githubSplit>) =>
      JSON.stringify({ events, labels });
    expect(strip(githubSplit("dev", scrambled, later))).toBe(
      strip(githubSplit("dev"))
    );
  }, 60_000);

  test("an opened row is byte-identical when everything any PR did after that opening is rewritten", () => {
    const byNumber = new Map(trails.map((trail) => [trail.pr.number, trail]));
    const opened = (trail: Trail, all: ReadonlyMap<number, Trail>) =>
      JSON.stringify(
        lifecycleEvents(trail, all).events.find(
          ({ input }) => input.type === "github.pull_request.opened"
        )
      );
    let stripped = 0;
    for (const trail of trails) {
      const time = Date.parse(trail.pr.createdAt);
      const rewritten = new Map(
        trails.map((other) => [other.pr.number, rewrittenAfter(other, time)])
      );
      const { pr, shown } = lifecycleEvents(trail, byNumber);
      stripped += Number(shown !== pr);
      expect(opened(rewrittenAfter(trail, time), rewritten)).toBe(
        opened(trail, byNumber)
      );
    }
    expect(stripped).toBeGreaterThan(0);
  }, 60_000);

  test("an opening is not rewritten around a PR that did not exist yet", () => {
    const [first, second] = trails.toSorted(
      (a, b) => Date.parse(a.pr.createdAt) - Date.parse(b.pr.createdAt)
    );
    if (!(first && second)) {
      throw new Error("dev has fewer than two trails");
    }
    const mentioning: Trail = {
      ...first,
      history: { ...first.history, body: `Follow-up to #${second.pr.number}` },
    };
    const { pr, shown } = lifecycleEvents(
      mentioning,
      new Map([
        [first.pr.number, mentioning],
        [second.pr.number, second],
      ])
    );
    expect(shown).toBe(pr);
  });

  test("a commit pushed while its PR sat closed before a reopen is not child_of it, and that PR is no stacked base then", () => {
    const sha = (letter: string) => letter.repeat(40);
    const day = (n: number, hour = 0) =>
      `2026-01-0${n}T${String(hour).padStart(2, "0")}:00:00Z`;
    const commit = (letter: string, parent?: string) => ({
      sha: sha(letter),
      parents: parent ? [sha(parent)] : [],
      authorName: "a",
      authoredDate: day(1),
      subject: letter,
    });
    const push = (ref: string, before: string, after: string, at: string) => ({
      type: "push" as const,
      ref,
      before: sha(before),
      after: sha(after),
      at,
    });
    const model = refModel(
      [
        push("main", "0", "a", day(1)),
        push("feat", "0", "b", day(1, 1)),
        push("feat", "b", "c", day(3)),
        push("feat", "c", "d", day(5)),
        push("early", "0", "e", day(3, 1)),
        push("late", "0", "f", day(5, 1)),
      ],
      [
        commit("a"),
        commit("b", "a"),
        commit("c", "b"),
        commit("d", "c"),
        commit("e", "c"),
        commit("f", "d"),
      ]
    );
    const pr = (
      number: number,
      headRef: string,
      openingBase: string,
      createdAt: string
    ) => ({
      number,
      headRef,
      openingBase,
      createdAt,
      mergedAt: null,
      closedAt: day(6),
    });
    const build = (gaps: readonly { from: string; to: string }[]) =>
      memberships(
        [
          { ...pr(1, "feat", "main", day(2)), gaps },
          pr(2, "early", "feat", day(3, 6)),
          pr(3, "late", "feat", day(5, 6)),
        ],
        model
      );
    const whileOpen = (members: ReturnType<typeof build>) =>
      Object.fromEntries(
        (members.get(1)?.commits ?? []).map((pushed) => [
          pushed.sha[0],
          pushed.whileOpen,
        ])
      );
    const reopened = build([{ from: day(2, 12), to: day(4) }]);
    expect(whileOpen(reopened)).toEqual({ b: false, c: false, d: true });
    expect(reopened.get(2)?.base).toBeUndefined();
    expect(reopened.get(3)?.base).toBe(1);
    const never = build([]);
    expect(whileOpen(never)).toEqual({ b: false, c: true, d: true });
    expect(never.get(2)?.base).toBe(1);
  });

  test("ref events in the same second replay in one order however they arrive", () => {
    const sha = (letter: string) => letter.repeat(40);
    const at = "2026-01-01T00:00:00Z";
    const push = (ref: string, before: string, after: string) => ({
      type: "push" as const,
      ref,
      before: sha(before),
      after: sha(after),
      at,
    });
    const events = [
      push("main", "b", "c"),
      push("zeta", "0", "c"),
      push("main", "0", "a"),
      push("alpha", "0", "c"),
      push("main", "a", "b"),
    ];
    const chain = (list: typeof events) =>
      inOrder(list)
        .filter(({ ref }) => ref === "main")
        .map(({ after }) => after[0]);
    expect(chain(events)).toEqual(["a", "b", "c"]);
    expect(inOrder(events.toReversed())).toEqual(inOrder(events));
    const graph = ["a", "b", "c"].map((letter, index, all) => ({
      sha: sha(letter),
      parents: index === 0 ? [] : [sha(all[index - 1] ?? "")],
      authorName: "a",
      authoredDate: at,
      subject: letter,
    }));
    for (const list of [events, events.toReversed()]) {
      const model = refModel(list, graph);
      expect(model.tipAt("main", Date.parse(at))).toBe(sha("c"));
      expect(model.delivered.get(sha("c"))?.ref).toBe("alpha");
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

  test("a PR merged or closed row carries the title at that moment, not the opening or masked one", () => {
    let renamed = 0;
    for (const { pr, history: own } of trails) {
      const endedAt = pr.mergedAt ?? pr.closedAt;
      const input = byKey.get(`pr-${pr.number}-ended`);
      if (!(endedAt && input)) {
        continue;
      }
      const title = titleAt(own, pr.title, Date.parse(endedAt));
      expect(input.title).toBe(
        `${pr.mergedAt ? "Merged" : "Closed"} #${pr.number}: ${title}`.slice(
          0,
          300
        )
      );
      renamed += Number(
        title !== titleAt(own, pr.title, Date.parse(pr.createdAt))
      );
    }
    expect(renamed).toBeGreaterThan(0);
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

describe("manifest", () => {
  const committed = JSON.parse(readFileSync(MANIFEST, "utf8"));
  const heldTemp = () =>
    pathToFileURL(`${mkdtempSync(join(tmpdir(), "v2-held-"))}/`);
  const attempt = (dir: URL, run: (held: () => URL) => unknown) => {
    let resolved = 0;
    let message = "";
    try {
      run(() => {
        resolved += 1;
        return dir;
      });
    } catch (error) {
      message = String(error);
    }
    return { message, resolved };
  };

  test("the raw, label guide and dev sections match what the builders produce from committed inputs", () => {
    expect(committedManifest()).toEqual({
      raw: committed.raw,
      guides: committed.guides,
      dev: committed.dev,
    });
  }, 120_000);

  test.if(heldRebuildOptedIn() && heldPresent("test"))(
    "the test section rebuilds from exactly the held inputs the manifest declares",
    () => {
      expect(heldManifest(committed.held.test)).toEqual({
        held: committed.held,
        test: committed.test,
      });
    },
    120_000
  );

  test("the default manifest command rebuilds dev only and carries the held sections over untouched", () => {
    const dir = heldTemp();
    writeFileSync(new URL("batch-0.json", dir), "altered");
    const { message, resolved } = attempt(dir, (held) =>
      expect(nextManifest(committed, [], held)).toEqual(committed)
    );
    expect(message).toBe("");
    expect(resolved).toBe(0);
  }, 120_000);

  test.if(!heldRebuildOptedIn())(
    "a held rebuild asks for the holder's opt-in before any held file is stat'ed, listed or hashed",
    () => {
      const dir = heldTemp();
      writeFileSync(new URL("batch-0.json", dir), "{}");
      const absent = new URL("absent/", dir);
      let rebuilt = 0;
      const rebuild = () => {
        rebuilt += 1;
        return "rebuilt";
      };
      for (const at of [dir, absent]) {
        for (const { message, resolved } of [
          attempt(at, (held) => heldManifest({}, { dir: held, rebuild })),
          attempt(at, (held) => nextManifest(committed, [HELD_FLAG], held)),
          attempt(at, (held) => openHeld("test", held, {})),
        ]) {
          expect(message).toContain(`${HELD_REBUILD_OPT_IN}=1`);
          expect(message).not.toContain("batch-0.json");
          expect(message).not.toContain(sha256("{}"));
          expect(resolved).toBe(0);
        }
      }
      expect(rebuilt).toBe(0);
      const opened = attempt(dir, (held) =>
        heldManifest({}, { dir: held, optedIn: true, rebuild })
      );
      expect(opened.message).toContain("batch-0.json is not declared");
      expect(opened.resolved).toBe(1);
      expect(JSON.parse(readFileSync(MANIFEST, "utf8"))).toEqual(committed);
    },
    120_000
  );

  test("an opted-in held rebuild checks the existing pins first and never repins", () => {
    const dir = heldTemp();
    let rebuilt = 0;
    const run = (declared: Record<string, string>) =>
      heldManifest(declared, {
        dir: () => dir,
        optedIn: true,
        rebuild: () => {
          rebuilt += 1;
          return "rebuilt";
        },
      });
    const pinned = { "batch-0.json": sha256("pinned") };
    expect(() => run(pinned)).toThrow("missing batch-0.json");
    writeFileSync(new URL("batch-0.json", dir), "altered");
    expect(() => run(pinned)).toThrow("manifest declares");
    expect(() => run({})).toThrow("is not declared");
    expect(rebuilt).toBe(0);
    writeFileSync(new URL("batch-0.json", dir), "pinned");
    expect(run(pinned)).toEqual({ held: { test: pinned }, test: "rebuilt" });
    expect(rebuilt).toBe(1);
    expect(JSON.parse(readFileSync(MANIFEST, "utf8"))).toEqual(committed);
  });

  test("no script, hook or workflow sets the held rebuild opt-in", () => {
    const root = new URL("../../../../../../", import.meta.url);
    const filesIn = (dir: string) =>
      readdirSync(new URL(dir, root), { withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map(({ name }) => `${dir}${name}`);
    const files = [
      "package.json",
      "turbo.json",
      "packages/ledger/package.json",
      ...filesIn(".husky/"),
      ...filesIn(".github/workflows/"),
    ];
    expect(files).toContain(".husky/pre-commit");
    for (const file of files) {
      expect(readFileSync(new URL(file, root), "utf8")).not.toContain(
        HELD_REBUILD_OPT_IN
      );
    }
  });

  test.if(!confirmOptedIn())(
    "confirm asks for the holder's opt-in before any confirm file is listed or hashed",
    () => {
      const dir = heldTemp();
      writeFileSync(new URL("batch-0.json", dir), "{}");
      const { message, resolved } = attempt(dir, (held) =>
        openHeld("confirm", held, {})
      );
      expect(message).toContain(CONFIRM_OPT_IN);
      expect(message).not.toContain("batch-0.json");
      expect(message).not.toContain(sha256("{}"));
      expect(resolved).toBe(0);
      expect(() => openHeld("test", () => dir, {}, true)).toThrow(
        "batch-0.json is not declared"
      );
    }
  );

  test("a held split refuses to build when a declared input is missing, altered or undeclared", () => {
    const declared: Record<string, string> = committed.held.test;
    const names = Object.keys(declared);
    expect(names.length).toBeGreaterThan(0);
    const dir = heldTemp();
    for (const name of names) {
      expect(() => verifyHeld("test", dir, declared)).toThrow(
        `missing ${name} (sha256 ${declared[name]})`
      );
    }
    writeFileSync(new URL("batch-0.json", dir), "{}");
    expect(() =>
      verifyHeld("test", dir, { "batch-0.json": sha256("other") })
    ).toThrow("manifest declares");
    expect(() => verifyHeld("test", dir, {})).toThrow("is not declared");
    expect(() =>
      verifyHeld("test", dir, { "batch-0.json": sha256("{}") })
    ).not.toThrow();
  });
});
