import { describe, expect, test } from "bun:test";
import { Effect } from "effect";
import type { LinkInput } from "../../../../src/links/link-input";
import { decide } from "./approach";
import { type Card, dryJudge, type Judge } from "./cards";
import { onlineClusters } from "./clusters";
import { conversationOf } from "./conversation";
import { selectExamples } from "./feedback";
import { hybrid } from "./hybrid";
import { choiceJudge } from "./jev-choice";
import { exactKey, summarize } from "./metrics";
import { partition } from "./partition";
import { visible } from "./profile";

const event = (
  seq: number,
  subject: string,
  text: string,
  details: Partial<LinkInput> = {}
): LinkInput => ({
  seq,
  subject,
  text,
  id: `event-${seq}`,
  organizationId: "org",
  title: "",
  type: "test",
  occurredAt: new Date(seq * 1000).toISOString(),
  ...details,
});
const pr = (seq: number, number: number, text: string) =>
  event(seq, `github:org/repo/pull/${number}`, text);
const issue = event(
  1,
  "linear:PAY-123",
  "Restore checkout after quote timeout"
);
const reply = (seq: number, text: string) =>
  event(seq, `slack:T/C/${seq}`, text, {
    data: { ts: String(seq), threadTs: "4" },
  });
const apply = (focal: LinkInput, events: readonly LinkInput[]) =>
  Effect.runSync(decide("hierarchy", focal, events, dryJudge));
const exactTargets = (decisions: ReturnType<typeof apply>) =>
  decisions
    .filter(({ level, abstain }) => level === "exact" && !abstain)
    .map(({ target }) => target);

describe("structure linking", () => {
  test("signed partition is transitive but cannot bridge a contradiction", () => {
    const edges = [
      { left: "a", right: "b", weight: 3 },
      { left: "b", right: "c", weight: 2 },
    ];
    expect(partition(["a", "b", "c"], edges).get("c")).toEqual(["a", "b", "c"]);
    expect(
      partition(
        ["a", "b", "c"],
        [
          ...edges,
          {
            left: "a",
            right: "c",
            weight: Number.NEGATIVE_INFINITY,
          },
        ]
      ).get("c")
    ).toEqual(["c"]);
  });

  test("conversation does not borrow evidence across a pivot or incompatible work cues", () => {
    const root = reply(4, "Checkout quote timeout");
    const same = reply(5, "Quote timeout again");
    const pivot = reply(6, "Unrelated: invoice spacing");
    const tail = reply(7, "Spacing is wrong");
    const noCues = () => new Set<string>();
    expect(conversationOf(same, [root], noCues)).toEqual([root, same]);
    expect(conversationOf(tail, [root, same, pivot], noCues)).toEqual([
      pivot,
      tail,
    ]);
    const cue = ({ seq }: LinkInput) => new Set(seq === 4 ? ["a"] : ["b"]);
    expect(conversationOf(same, [root], cue)).toEqual([same]);
  });

  test("puts multiple sibling PRs in one item without treating a shared file as exact", () => {
    const history = [
      issue,
      pr(2, 11, "Fixes PAY-123. checkout.ts and recover.ts"),
      pr(3, 12, "Fixes PAY-123. checkout.ts and observe.ts"),
    ];
    const ambiguous = apply(reply(4, "checkout.ts"), history);
    expect(ambiguous.find(({ level }) => level === "work")?.target).toBe(
      issue.subject
    );
    expect(ambiguous.find(({ level }) => level === "exact")?.abstain).toBe(
      true
    );
    const distinctive = apply(reply(5, "checkout.ts recover.ts"), history);
    expect(exactTargets(distinctive)).toEqual([history[1]?.subject]);
  });

  test("full-exact lets Jev decide between every sibling without a lexical veto", () => {
    const left = pr(2, 11, "Fixes PAY-123. checkout.ts and recover.ts");
    const right = pr(3, 12, "Fixes PAY-123. checkout.ts and observe.ts");
    const cards: Card[] = [];
    const judge: Judge = (card, fallback) => {
      cards.push(card);
      return Effect.succeed(card.level === "exact" ? right.subject : fallback);
    };
    const result = Effect.runSync(
      decide("full-exact", reply(4, "checkout.ts"), [issue, left, right], judge)
    );
    expect(exactTargets(result)).toEqual([right.subject]);
    const card = cards[1];
    expect(card?.candidateCards.map(({ label }) => label)).toEqual(
      expect.arrayContaining([left.subject, right.subject, issue.subject])
    );
    expect(card?.context).toContain("recover.ts");
    expect(card?.context).toContain("observe.ts");
  });

  test("joint emits a consistent work/exact pair or keeps only work in one call", () => {
    const target = pr(2, 11, "Fixes PAY-123. checkout.ts");
    for (const allowExact of [true, false]) {
      const cards: Card[] = [];
      const judge: Judge = (card) => {
        cards.push(card);
        const pick = card.candidateCards.find(({ label }) =>
          allowExact
            ? label.endsWith(` + ${target.subject}`)
            : !label.includes(" + ")
        );
        return Effect.succeed(pick?.label);
      };
      const result = Effect.runSync(
        decide("joint", reply(4, "checkout.ts"), [issue, target], judge)
      );
      expect(cards.map(({ level }) => level)).toEqual(["joint"]);
      expect(result.find(({ level }) => level === "work")?.target).toBe(
        issue.subject
      );
      expect(exactTargets(result)).toEqual(allowExact ? [target.subject] : []);
    }
  });

  test("collective review asks Jev to adjudicate contradictory sibling leads", () => {
    const left = pr(2, 11, "Fixes PAY-123. checkout.ts recover.ts");
    const right = pr(3, 12, "Fixes PAY-123. checkout.ts observe.ts");
    const root = reply(4, "checkout.ts recover.ts");
    const focal = reply(5, "checkout.ts observe.ts");
    const cards: Card[] = [];
    const judge: Judge = (card, fallback) => {
      cards.push(card);
      return Effect.succeed(
        card.context?.includes("favor different") ? right.subject : fallback
      );
    };
    const result = Effect.runSync(
      decide("collective-review", focal, [issue, left, right, root], judge)
    );
    expect(exactTargets(result)).toEqual([right.subject]);
    const context = cards.at(-1)?.context;
    expect(context).toContain(
      `favor different exact targets: ${left.subject}, ${right.subject}`
    );
    expect(cards.at(-1)?.focal).toContain("observe.ts");
  });

  test("hybrid keeps online work and only accepts a flat exact pick inside it", () => {
    const left = pr(2, 11, "Fixes PAY-123. checkout.ts recover.ts");
    const unrelated = pr(3, 12, "Invoice billing spacing");
    const focal = reply(4, "checkout.ts recover.ts invoice spacing");
    const workJudge: Judge = () => Effect.succeed(left.subject);
    const run = (pick: string) =>
      Effect.runSync(
        hybrid(focal, [issue, left, unrelated], workJudge, () =>
          Effect.succeed(pick)
        )
      );
    const aligned = run(left.subject);
    const conflict = run(unrelated.subject);
    expect(
      aligned
        .filter(({ level }) => level === "work")
        .map(({ target }) => target)
    ).toEqual([issue.subject]);
    expect(exactTargets(aligned)).toEqual([left.subject]);
    expect(conflict.filter(({ level }) => level === "work")).toEqual(
      aligned.filter(({ level }) => level === "work")
    );
    expect(conflict.find(({ level }) => level === "exact")?.abstain).toBe(true);
  });

  test("forced review reconsiders exact abstention without a conflicting reply", () => {
    const left = pr(2, 11, "Fixes PAY-123. checkout.ts recover.ts");
    const right = pr(3, 12, "Fixes PAY-123. checkout.ts observe.ts");
    const cards: Card[] = [];
    const judge: Judge = (card) => {
      cards.push(card);
      if (card.level === "work") {
        return Effect.succeed(card.candidateCards[0]?.label);
      }
      return Effect.succeed(card.context ? right.subject : undefined);
    };
    const result = Effect.runSync(
      decide(
        "collective-always-review",
        reply(4, "checkout.ts"),
        [issue, left, right],
        judge
      )
    );
    expect(exactTargets(result)).toEqual([right.subject]);
    expect(cards.at(-1)?.context).toContain(
      "initial exact pass selected: none"
    );
    expect(cards.at(-1)?.context).not.toContain("favor different");
  });

  test("can inherit a prior root reference, but not a later edit", () => {
    const anchor = pr(1, 11, "Hydrate a viewport");
    const root = reply(4, "Please check https://github.com/org/repo/pull/11");
    const focal = reply(5, "LGTM");
    const run = (events: readonly LinkInput[]) =>
      exactTargets(
        Effect.runSync(decide("collective", focal, events, dryJudge))
      );
    expect(run([anchor, root])).toEqual([anchor.subject]);
    expect(
      run([anchor, { ...root, occurredAt: new Date(9000).toISOString() }])
    ).toEqual([]);
  });

  test("excludes future, simultaneous and other-organization evidence", () => {
    const focal = reply(7, "checkout");
    const sameTime = (seq: number) =>
      event(seq, "linear:OTHER-23", "checkout", {
        occurredAt: focal.occurredAt,
      });
    expect(
      visible(focal, [
        focal,
        sameTime(6),
        sameTime(7),
        pr(8, 11, "checkout"),
        { ...issue, organizationId: "another" },
      ])
    ).toEqual([]);
    expect(
      onlineClusters([issue, pr(2, 11, "Fixes PAY-123")])[0]?.members
    ).toHaveLength(2);
    expect(
      exactTargets(
        Effect.runSync(
          decide("online", focal, [pr(8, 11, "checkout")], dryJudge)
        )
      )
    ).toEqual([]);
  });

  test("uses feedback strictly after observation and only when it is permitted", () => {
    const focal = reply(7, "checkout");
    const confirmed = {
      focal: "observed text",
      candidate: "checkout",
      verdict: "confirmed",
    } as const;
    const rejected = { ...confirmed, verdict: "rejected" } as const;
    const labels = [
      { example: confirmed, observedAt: 1000, organizationId: "org" },
      { example: rejected, observedAt: 2000, organizationId: "other" },
      { example: rejected, observedAt: 7000, organizationId: "org" },
    ];
    expect(selectExamples(labels, focal, 4)).toEqual([confirmed]);
    const cards: Card[] = [];
    const judge: Judge = (card) =>
      Effect.sync(() => cards.push(card)).pipe(Effect.as(undefined));
    expect(
      exactTargets(
        Effect.runSync(
          decide("feedback", focal, [issue], judge, { labels, budget: 4 })
        )
      )
    ).toEqual([]);
    expect(cards[0]?.examples).toEqual([confirmed]);
  });

  test("Choice fails closed on partial replies, ties, none, and narrow margins", () => {
    const card = {
      candidateCards: [{ label: issue.subject, text: issue.text ?? "" }],
      examples: [],
      focal: "checkout timeouts",
      level: "work",
    } as const;
    const choose = (answers: Record<string, number>, margin = 0) =>
      Effect.runSync(
        choiceJudge(
          {
            model: "test",
            decide: () =>
              Effect.succeed({
                answers,
                costUsd: 0,
                model: "test",
                ms: 0,
                usage: { inputTokens: 0, outputTokens: 0 },
              }),
          },
          margin
        )(card, issue.subject)
      );
    expect(choose({ "link/g0_c0": 0.7, "link/none": 0.3 })).toBe(issue.subject);
    expect(choose({ "link/g0_c0": 0.6, "link/none": 0.4 }, 0.1)).toBe(
      issue.subject
    );
    expect(
      choose({ "link/g0_c0": 0.6, "link/none": 0.4 }, 0.25)
    ).toBeUndefined();
    expect(choose({ "link/g0_c0": 0.9 })).toBeUndefined();
    expect(choose({ "link/g0_c0": 0.5, "link/none": 0.5 })).toBeUndefined();
    expect(choose({ "link/g0_c0": 0.3, "link/none": 0.7 })).toBeUndefined();
  });

  test("scores exact abstention independently of a work prediction", () => {
    const decisions = apply(reply(4, "checkout.ts"), [
      issue,
      pr(2, 11, "Fixes PAY-123. checkout.ts"),
      pr(3, 12, "Fixes PAY-123. checkout.ts"),
    ]);
    const work = new Set([issue.subject]);
    const row = {
      decisions,
      ids: false,
      tier: "test",
      work,
      workFor: (subject: string) => subject,
    };
    const score = summarize([
      { ...row, exact: new Set<string>() },
      {
        ...row,
        exact: new Set([exactKey("github:org/repo/pull/11", "discusses")]),
      },
    ]);
    expect(score.work.precision).toBe(1);
    expect(score.exact.recall).toBe(0);
    expect(score.exactNegativeAbstainRecall).toBe(1);
    expect(score.exactAbstainAccuracy).toBe(0.5);
  });

  test("leaves unrelated and omitted PRs out of a multi-target deployment", () => {
    const one = pr(1, 11, "Retry suspended tax lookups");
    const two = pr(2, 12, "Update receipts");
    const omitted = pr(3, 13, "Retry suspended tax lookups");
    const focal = reply(
      7,
      "Shipped https://github.com/org/repo/pull/11 and https://github.com/org/repo/pull/12"
    );
    expect(exactTargets(apply(focal, [one, two, omitted]))).toEqual([
      one.subject,
      two.subject,
    ]);
  });
});
