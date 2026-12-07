import { describe, expect, test } from "bun:test";
import {
  askedOf,
  type Linked,
  shortlist,
} from "../../src/links/judge/shortlist";
import type { WorkDoc } from "../../src/links/judge/work-doc";
import { seed } from "../../src/links/model/seed";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const doc = (
  subject: string,
  title: string,
  extra: Partial<Pick<WorkDoc, "first" | "lines" | "people">> = {}
) => {
  const first = extra.first ?? 0;
  return {
    subject,
    kind: subject.startsWith("slack:") ? "thread" : "pull request",
    firstEvent: `evt_${subject}`,
    title,
    lines: extra.lines ?? [],
    people: extra.people ?? new Set<string>(),
    first,
    last: first,
  } satisfies WorkDoc;
};

const PR = "github:acme/app/pull/1418";
const OTHER = "github:acme/app/pull/77";
const THREAD = "slack:C1:1.0";

const only = (...kinds: string[]) =>
  seed.signals.filter((signal) => kinds.includes(signal.kind));

const listed = (
  source: WorkDoc,
  pool: readonly WorkDoc[],
  options: {
    readonly cited?: ReadonlySet<string>;
    readonly kept?: ReadonlySet<string>;
    readonly linked?: Linked;
    readonly signals?: typeof seed.signals;
    readonly size?: number;
  } = {}
) =>
  shortlist(source, pool, {
    cited: options.cited ?? new Set(),
    kept: options.kept ?? new Set(),
    linked: options.linked ?? new Map(),
    signals: options.signals ?? seed.signals,
    size: options.size ?? 6,
  });

const subjects = (result: ReturnType<typeof shortlist>) =>
  result.ranked.map(({ doc: found }) => found.subject);

describe("citations", () => {
  test("a bare #number in a thread shortlists the PR with that number", () => {
    const { ranked } = listed(
      doc(THREAD, "#1418 is ready for review whenever"),
      [
        doc(PR, "Apply the discount before VAT on invoices"),
        doc(OTHER, "Tidy the footer", { first: 60 * DAY }),
      ]
    );
    expect(ranked.map((row) => [row.doc.subject, row.cited])).toEqual([
      [PR, true],
    ]);
  });

  test("a number inside a URL path is not a bare citation", () => {
    const { ranked } = listed(
      doc(THREAD, "see https://ci.example/run/1418 for logs"),
      [doc(PR, "Apply the discount before VAT on invoices")]
    );
    expect(ranked).toEqual([]);
  });

  test("an empty shortlist still reports its best candidate's score", () => {
    const { ranked, best } = listed(
      doc(THREAD, "the office plants need watering"),
      [doc(PR, "Apply the discount before VAT on invoices")]
    );
    expect(ranked).toEqual([]);
    expect(best).toBeGreaterThan(0);
  });

  test("a standing judged target is kept even when it falls off the shortlist", () => {
    const result = listed(
      doc(THREAD, "the office plants need watering"),
      [doc(PR, "Apply the discount before VAT on invoices")],
      { kept: new Set([PR]) }
    );
    expect(subjects(result)).toEqual([PR]);
  });

  test("a standing target that is gone or no longer judgeable counts as asked", () => {
    const gone = "linear:ENG-1";
    const asked = askedOf([], new Set([PR, gone]), [
      doc(PR, "Apply the discount before VAT on invoices"),
    ]);
    expect([...asked]).toEqual([gone]);
  });
});

describe("signals", () => {
  test("meaning finds a spelling variant that shares no whole word", () => {
    const source = doc(THREAD, "the check-out keeps breaking");
    const pool = [
      doc(PR, "Checkout broken on Safari"),
      doc(OTHER, "Tidy the footer links"),
    ];
    expect(
      subjects(listed(source, pool, { signals: only("lexical") }))
    ).toEqual([]);
    expect(
      subjects(listed(source, pool, { signals: only("embedding") }))
    ).toEqual([PR]);
  });

  test("shared people and recent activity together shortlist a PR with no words in common", () => {
    const ayush = new Set(["per_ayush"]);
    const source = doc(THREAD, "anyone else seeing this?", {
      first: 10 * DAY,
      people: ayush,
    });
    const pool = [
      doc(PR, "Persist carts across sessions", {
        first: 9 * DAY,
        people: ayush,
      }),
      doc(OTHER, "Persist carts across sessions", { first: 9 * DAY }),
    ];
    expect(subjects(listed(source, pool))).toEqual([PR]);
  });

  test("recent activity alone is not enough", () => {
    const source = doc(THREAD, "anyone else seeing this?", { first: DAY });
    expect(subjects(listed(source, [doc(PR, "Tidy the footer")]))).toEqual([]);
  });

  test("people and time order candidates that share the same words", () => {
    const ines = new Set(["per_ines"]);
    const source = doc(THREAD, "refund webhook retries pile up", {
      first: 20 * DAY,
      people: ines,
    });
    const pool = [
      doc(OTHER, "Refund webhook retries", { first: 2 * DAY }),
      doc(PR, "Refund webhook retries", { first: 19 * DAY, people: ines }),
    ];
    expect(subjects(listed(source, pool))).toEqual([PR, OTHER]);
  });

  test.each([
    ["thread", "what its conversation already links to"],
    ["usual", "where its channel and author usually link"],
  ])("the %s signal shortlists %s", (name) => {
    const source = doc(THREAD, "same here, still broken");
    const pool = [doc(PR, "Persist carts across sessions")];
    expect(subjects(listed(source, pool))).toEqual([]);
    expect(
      subjects(
        listed(source, pool, { linked: new Map([[name, new Map([[PR, 1]])]]) })
      )
    ).toEqual([PR]);
  });

  test("the shipped signal needs a second signal to shortlist", () => {
    const source = doc(THREAD, "payments look off since the deploy", {
      first: 5 * DAY,
    });
    const shipped: Linked = new Map([["shipped", new Map([[PR, 1]])]]);
    expect(
      subjects(
        listed(source, [doc(PR, "Persist carts", { first: 5 * DAY })], {
          linked: shipped,
        })
      )
    ).toEqual([PR]);
    expect(
      subjects(
        listed(source, [doc(PR, "Persist carts", { first: 40 * DAY })], {
          linked: shipped,
        })
      )
    ).toEqual([]);
  });

  test("each signal keeps to its window", () => {
    const source = doc(THREAD, "refund webhook retries pile up", {
      first: 100 * DAY,
    });
    expect(
      subjects(
        listed(source, [doc(PR, "Refund webhook retries", { first: 10 * DAY })])
      )
    ).toEqual([]);
  });
});

describe("bound", () => {
  test("the shortlist never exceeds its size, however many signals fire", () => {
    const source = doc(THREAD, "refund webhook retries pile up");
    const pool = Array.from({ length: 20 }, (_, n) =>
      doc(`github:acme/app/pull/${n + 1}`, `Refund webhook retries ${n}`)
    );
    const linked: Linked = new Map(
      ["thread", "usual", "shipped"].map((name) => [
        name,
        new Map(pool.map(({ subject }) => [subject, 1])),
      ])
    );
    expect(listed(source, pool, { linked, size: 6 }).ranked).toHaveLength(6);
  });

  test("cited candidates come first", () => {
    const source = doc(THREAD, "refund webhook retries, see #9");
    const pool = Array.from({ length: 10 }, (_, n) =>
      doc(`github:acme/app/pull/${n + 1}`, `Refund webhook retries ${n}`)
    );
    expect(subjects(listed(source, pool, { size: 2 }))[0]).toBe(
      "github:acme/app/pull/9"
    );
  });
});

test("words past the scored prefix do not shortlist a candidate", () => {
  const { ranked } = listed(
    doc(THREAD, "the office plants need watering"),
    [
      doc(PR, "Apply the discount before VAT on invoices", {
        lines: ["ab ".repeat(1500), "the office plants need watering"],
      }),
    ],
    { signals: only("lexical", "embedding") }
  );
  expect(ranked).toEqual([]);
});
