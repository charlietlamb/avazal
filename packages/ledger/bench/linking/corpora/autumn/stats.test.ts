import { describe, expect, test } from "bun:test";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type SchemaAST as AST, Schema } from "effect";
import { UnsafePrivatePath, writePrivate } from "../../private-files";
import { syntheticDropRate } from "./drop-rate";
import { release } from "./release";
import { contentHash, withoutOrphans } from "./row";
import {
  MAX_COUNT,
  markReleased,
  Stats,
  sliceMismatches,
  statsOf,
  statsOfFiles,
  UNSAFE,
  writeStats,
} from "./stats";
import {
  attack,
  attackTruth,
  type Cell,
  cellOf,
  type Truth,
} from "./stats-attack";
import {
  jsonl,
  message,
  random,
  row,
  scrubber,
  sensitive,
  text,
} from "./test-fixtures";

const at = (seconds: number) => `${1_733_356_800 + seconds}.000100`;
const stamp = (seconds: number) => `${1_733_400_000 + seconds}.000100`;
const SPACING = 200_000;
const DROPPED = "password hunter2";

type Size = "short" | "medium" | "long";
interface Look {
  readonly reference?: boolean;
  readonly size?: Size;
}
interface Thread {
  readonly drop?: boolean;
  readonly droppedReplies?: number;
  readonly replies?: readonly number[];
}

const PAD: Record<Size, string> = {
  short: "update",
  medium: "update ".repeat(8).trim(),
  long: "update ".repeat(35).trim(),
};
const bodyOf = ({ reference = false, size = "short" }: Look) =>
  `${reference ? "ABC-12" : "status"} ${PAD[size]}`;

const steps = (count: number) =>
  Array.from({ length: count }, (_, step) => (step + 1) * 30);
const ALL_LATENCIES = [30, 1200, 7200, 100_000, 100_100, 100_200];
const mixed = (index: number): Look => ({
  reference: index % 4 === 0,
  size: (["short", "medium", "long"] as const)[index % 3],
});

const exportOf = (
  threads: readonly Thread[],
  look: (index: number) => Look = mixed,
  rootless: readonly boolean[] = []
) => {
  const s = scrubber();
  const channel = s.channelOf("C01ENG00001");
  let index = 0;
  const kept = () => text(bodyOf(look(index++)));
  const result = release({
    channelOf: new Map([["conv-eng", channel]]),
    kindOf: new Map([[channel, "public"]]),
    messages: [
      ...threads.flatMap((thread, at) => {
        const root = stamp(at * SPACING);
        return [
          message(root, thread.drop ? text(DROPPED) : kept()),
          ...(thread.replies ?? []).map((after) =>
            message(stamp(at * SPACING + after), kept(), {
              threadRootId: root,
            })
          ),
          ...Array.from({ length: thread.droppedReplies ?? 0 }, (_, step) =>
            message(stamp(at * SPACING + 45 + step), text(DROPPED), {
              threadRootId: root,
            })
          ),
        ];
      }),
      ...rootless.map((drop, step) =>
        message(
          stamp(threads.length * SPACING + step * 10),
          text(drop ? DROPPED : "status update"),
          {
            threadRootId: stamp(-SPACING + step),
          }
        )
      ),
    ],
    scrubber: s,
    sensitive,
  });
  return { rows: result.rows, slices: result.slices };
};
type Export = ReturnType<typeof exportOf>;

const SPINE: readonly Thread[] = [
  ...Array.from({ length: 5 }, () => ({ replies: [30] })),
  ...Array.from({ length: 5 }, () => ({ replies: [1200, 7200, 100_000] })),
  ...Array.from({ length: 5 }, () => ({ replies: steps(6) })),
];
const SPINE_MESSAGES = 65;
const zeroReply = (count: number): Thread[] =>
  Array.from({ length: count }, () => ({}));

const summaryOf = ({ rows, slices }: Export) =>
  JSON.stringify({ sha256: contentHash(jsonl(rows)), slices });

const written = (corpus: Export) => {
  const result = statsOfFiles(jsonl(corpus.rows), summaryOf(corpus));
  if (!("json" in result)) {
    throw new Error(`expected a stats file, got: ${result.refused}`);
  }
  return result.json;
};

const attacked = (corpus: Export) => {
  const json = written(corpus);
  const result = attack(json, corpus.rows, corpus.slices);
  expect(result.disclosed).toEqual([]);
  expect(result.unfinished).toBe(0);
  return { json, stats: JSON.parse(json), ...result };
};

const refusalOf = (corpus: Export) =>
  statsOfFiles(jsonl(corpus.rows), summaryOf(corpus));

const pathsOf = (value: unknown, prefix = ""): string[] =>
  typeof value === "object" && value !== null
    ? Object.entries(value).flatMap(([key, inner]) =>
        pathsOf(inner, `${prefix}${key}.`)
      )
    : [prefix.slice(0, -1)];

const healthy = () => exportOf([...SPINE, ...zeroReply(1000)]);

const solWitness = (extra: readonly Thread[] = []) =>
  exportOf(
    [
      ...Array.from(
        { length: 1000 },
        (_, i): Thread => ({
          replies: i % 3 === 0 ? steps((i % 4) + 1) : [],
          droppedReplies: i < 28 ? 1 : 0,
        })
      ),
      ...Array.from({ length: 22 }, () => ({ drop: true })),
      ...extra,
    ],
    mixed,
    [true, true, true, true, false, false]
  );

const leafTypes = (ast: AST.AST): string[] => {
  switch (ast._tag) {
    case "TypeLiteral":
      return ast.propertySignatures.flatMap(({ type }) => leafTypes(type));
    case "Union":
      return ast.types.flatMap(leafTypes);
    case "Refinement":
    case "Transformation":
      return leafTypes(ast.from);
    default:
      return [ast._tag];
  }
};

const literalsOf = (ast: AST.AST): unknown[] => {
  switch (ast._tag) {
    case "TypeLiteral":
      return ast.propertySignatures.flatMap(({ type }) => literalsOf(type));
    case "Union":
      return ast.types.flatMap(literalsOf);
    case "Literal":
      return [ast.literal];
    default:
      return [];
  }
};

describe("stats file", () => {
  test("the schema has numbers only, no free text and no nulls", () => {
    expect(new Set(leafTypes(Stats.ast))).toEqual(
      new Set(["Literal", "NumberKeyword"])
    );
    expect(literalsOf(Stats.ast).every((v) => typeof v === "number")).toBe(
      true
    );
  });

  test("published counts are right and the attacker proves nothing small", () => {
    const { stats, json, checked } = attacked(healthy());
    expect(checked).toBe(952);
    expect(stats).toEqual({
      schemaVersion: 4,
      messages: 1065,
      threads: 1015,
      replies: 50,
      replyLatency: {
        "under-10m": 35,
        "10m-1h": 5,
        "1h-1d": 5,
        "over-1d": 5,
      },
      lengthChars: { "1-20": 355, "21-200": 355, "201+": 355 },
      withReference: 265,
      dropsAtLeastPercent: 0,
    });
    for (const leaked of ["channel-", "person-", "ABC-12", "status"]) {
      expect(json).not.toContain(leaked);
    }
  }, 300_000);

  test("every file has the same fixed shape", () => {
    const first = pathsOf(attacked(healthy()).stats);
    const second = pathsOf(
      attacked(
        solWitness(
          zeroReply(0).concat(
            Array.from({ length: 5 }, () => ({ replies: ALL_LATENCIES }))
          )
        )
      ).stats
    );
    expect(second).toEqual(first);
    expect(first).not.toContain("drops.replies.orphaned");
  }, 600_000);

  test("any small cell refuses with one fixed reason that names no cell", () => {
    const cases = [
      exportOf([...SPINE.slice(0, 9), ...zeroReply(1000)]),
      exportOf([...SPINE, ...zeroReply(1000)], () => ({ reference: true })),
      exportOf([...SPINE, ...zeroReply(1000)], () => ({})),
      exportOf(zeroReply(1000)),
    ];
    for (const corpus of cases) {
      expect(refusalOf(corpus)).toEqual({ refused: UNSAFE });
      expect(statsOf(corpus.rows, corpus.slices).safe).toBe(false);
    }
  });

  test("Sol's witness through the writer: refused as is, no orphan count once written", () => {
    const witness = solWitness();
    expect(witness.rows).toHaveLength(1835);
    expect(witness.slices.replies.orphaned).toBe(2);
    expect(witness.slices.threads).toMatchObject({ partial: 28, lost: 28 });
    expect(refusalOf(witness)).toEqual({ refused: UNSAFE });
    const fuller = solWitness(
      Array.from({ length: 5 }, () => ({ replies: ALL_LATENCIES }))
    );
    const { stats, json } = attacked(fuller);
    expect(stats.dropsAtLeastPercent).toBe(1);
    expect(json).not.toContain("orphan");
    expect(json).not.toContain("partial");
  }, 300_000);

  test("995 of 1,000 carry a reference and 990 are short: nothing small is proved", () => {
    const corpus = exportOf(
      [...SPINE, ...zeroReply(1000 - SPINE_MESSAGES)],
      (i) => ({
        reference: i >= 5,
        size: (["short", "medium", "long"] as const)[
          Number(i >= 990) + Number(i >= 995)
        ],
      })
    );
    expect(corpus.rows).toHaveLength(1000);
    const { stats } = attacked(corpus);
    expect(stats.withReference).toBe(995);
    expect(stats.lengthChars["1-20"]).toBe(990);
  }, 300_000);

  test("Sol's 405 / 600 / 1,000 margins: one shared message is not proved, and would be with an exact total", () => {
    const corpus = exportOf(
      [...SPINE, ...zeroReply(1000 - SPINE_MESSAGES)],
      (i) => ({
        reference: i < 403,
        size: i >= 402 ? "short" : (["medium", "long"] as const)[i % 2],
      })
    );
    const { stats, json, zeroRuledOut } = attacked(corpus);
    expect([
      stats.withReference,
      stats.lengthChars["1-20"],
      stats.messages,
    ]).toEqual([405, 600, 1000]);
    const referencedAndShort = "01234/0/0";
    expect(zeroRuledOut).not.toContain(referencedAndShort);
    expect(
      attack(json, corpus.rows, corpus.slices, { exact: ["messages"] })
        .zeroRuledOut
    ).toContain(referencedAndShort);
  }, 300_000);

  test("Opus's 403 / 603 / 1,002: rounding proves a lower bound of 4 shared messages, never an upper bound under 5", () => {
    const corpus = exportOf(
      [...SPINE, ...zeroReply(1002 - SPINE_MESSAGES)],
      (i) => ({
        reference: i < 403,
        size: i >= 399 ? "short" : (["medium", "long"] as const)[i % 2],
      })
    );
    expect(corpus.rows).toHaveLength(1002);
    const { stats, zeroRuledOut } = attacked(corpus);
    expect([
      stats.withReference,
      stats.lengthChars["1-20"],
      stats.messages,
    ]).toEqual([405, 605, 1000]);
    expect(zeroRuledOut).toContain("01234/0/0");
  }, 300_000);

  test("Opus's probe: two threads with exactly 5 replies and five with 6 leave no per-thread count in the file", () => {
    const corpus = exportOf([
      ...SPINE,
      ...zeroReply(1000),
      ...Array.from({ length: 2 }, () => ({ replies: steps(5) })),
      ...Array.from({ length: 5 }, () => ({ replies: steps(6) })),
    ]);
    const { json } = attacked(corpus);
    expect(json).not.toContain("repliesPerThread");
    expect(Object.keys(Stats.fields)).not.toContain("repliesPerThread");
  }, 300_000);

  test("A inside B, C outside B: B minus A is published or the file is refused", () => {
    const big = Array.from({ length: 5 }, () => ({ replies: steps(116) }));
    const corpus = exportOf([...SPINE.slice(0, 10), ...big, ...zeroReply(400)]);
    const { stats } = attacked(corpus);
    expect(stats.threads).toBe(415);
    expect(stats.replies).toBe(600);
    const thin = exportOf([...SPINE.slice(0, 8), ...big, ...zeroReply(400)]);
    expect(refusalOf(thin)).toEqual({ refused: UNSAFE });
  }, 300_000);

  test("orphaned replies inside the drops: only the band is published", () => {
    const corpus = exportOf(
      [
        ...SPINE,
        ...zeroReply(1000),
        ...Array.from({ length: 30 }, () => ({
          droppedReplies: 1,
          replies: [],
        })),
      ],
      mixed,
      [false, false, true]
    );
    expect(corpus.slices.replies.orphaned).toBe(2);
    const { stats } = attacked(corpus);
    expect(stats.dropsAtLeastPercent).toBe(1);
  }, 300_000);

  test("random exports through the writer: written files prove nothing small", () => {
    const next = random(1300);
    let wrote = 0;
    for (let round = 0; round < 4; round++) {
      const threads = Array.from(
        { length: 700 + Math.floor(next() * 200) },
        (): Thread => ({
          drop: next() < 0.03,
          droppedReplies: next() < 0.05 ? 1 : 0,
          replies: Array.from(
            { length: [0, 0, 0, 1, 1, 2, 3, 6][Math.floor(next() * 8)] ?? 0 },
            () => ALL_LATENCIES[Math.floor(next() * ALL_LATENCIES.length)] ?? 30
          ).toSorted((a, b) => a - b),
        })
      );
      const corpus = exportOf(
        threads,
        () => ({
          reference: next() < 0.3,
          size: (["short", "medium", "long"] as const)[Math.floor(next() * 3)],
        }),
        [next() < 0.5]
      );
      const result = refusalOf(corpus);
      if ("json" in result) {
        wrote++;
        expect(
          attack(result.json, corpus.rows, corpus.slices).disclosed
        ).toEqual([]);
      } else {
        expect(result).toEqual({ refused: UNSAFE });
      }
    }
    expect(wrote).toBeGreaterThan(0);
  }, 600_000);

  test("the schema refuses small, fractional, unrounded and absurd counts", () => {
    const valid = JSON.parse(written(healthy()));
    for (const bad of [3, 12.5, 12, 0, MAX_COUNT + 5]) {
      expect(
        Schema.decodeUnknownEither(Stats)({ ...valid, messages: bad })._tag
      ).toBe("Left");
    }
    expect(
      Schema.decodeUnknownEither(Stats)({ ...valid, dropsAtLeastPercent: 2 })
        ._tag
    ).toBe("Left");
  });

  test("a corpus under the minimum writes nothing but the reason", () => {
    const small = exportOf(SPINE);
    expect(refusalOf(small)).toEqual({
      refused: expect.stringContaining("fewer than"),
    });
  });

  test("messages read have no cap, so a huge drop count only moves the band", () => {
    const corpus = healthy();
    const extra = MAX_COUNT;
    const grow = <S extends { read: number; dropped: number }>(slice: S) => ({
      ...slice,
      read: slice.read + extra,
      dropped: slice.dropped + extra,
    });
    const edited = {
      ...corpus,
      slices: {
        ...corpus.slices,
        roots: grow(corpus.slices.roots),
        public: grow(corpus.slices.public),
        threads: {
          ...corpus.slices.threads,
          read: corpus.slices.threads.read + extra,
          lost: corpus.slices.threads.lost + extra,
        },
      },
    };
    const { stats } = attacked(edited);
    expect(stats.dropsAtLeastPercent).toBe(20);
  }, 300_000);

  test("Sol's cap edge: role bins at their floors sum to the cap, and only a cap on reads would prove zero lost", () => {
    const [root, short, medium, long, withRef, without] = [0, 0, 1, 2, 0, 1];
    const truth: Truth = [
      [cellOf(root, short, withRef), 20],
      [cellOf(root, short, without), 9_999_868],
      [cellOf(root, medium, without), 30],
      [cellOf(root, long, without), 30],
      ...[1, 2, 3, 4].map((latency): [Cell, number] => [
        cellOf(latency, short, without),
        13,
      ]),
    ];
    const file = {
      schemaVersion: 4,
      messages: MAX_COUNT,
      threads: 9_999_950,
      replies: 50,
      replyLatency: {
        "under-10m": 15,
        "10m-1h": 15,
        "1h-1d": 15,
        "over-1d": 15,
      },
      lengthChars: { "1-20": 9_999_940, "21-200": 30, "201+": 30 },
      withReference: 20,
      dropsAtLeastPercent: 0,
    };
    expect(Schema.decodeUnknownEither(Stats)(file)._tag).toBe("Right");
    const json = JSON.stringify(file);
    const asReleased = attackTruth(json, truth, 0);
    expect(asReleased.disclosed).toEqual([]);
    expect(asReleased.unfinished).toBe(0);
    expect(attackTruth(json, truth, 0, { capOnRead: true }).disclosed).toEqual([
      "drops",
    ]);
  }, 600_000);

  test("slices that contradict the rows are refused, however consistent", () => {
    const corpus = healthy();
    const edited = {
      ...corpus,
      slices: {
        ...corpus.slices,
        roots: {
          ...corpus.slices.roots,
          exported: 0,
          orphaned: corpus.slices.roots.orphaned + 200,
        },
        threads: { ...corpus.slices.threads, read: 0 },
      },
    };
    expect(sliceMismatches(corpus.rows, corpus.slices)).toEqual([]);
    expect(sliceMismatches(corpus.rows, edited.slices)).toEqual(
      expect.arrayContaining([
        "roots.exported",
        "roots.orphaned",
        "threads.read",
      ])
    );
    expect(refusalOf(edited)).toEqual({
      refused: expect.stringContaining("roots.exported"),
    });
  });

  test("undecodable lines and rootless replies are refused, not skipped", () => {
    const corpus = healthy();
    const refusedFor = (messages: string) =>
      statsOfFiles(
        messages,
        JSON.stringify({ sha256: contentHash(messages), slices: corpus.slices })
      );
    expect(refusedFor(`${jsonl(corpus.rows)}not json\n`)).toEqual({
      refused: "some lines of messages.jsonl do not decode to a message",
    });
    expect(
      refusedFor(jsonl([...corpus.rows, row("bad", { ts: "yesterday" })]))
    ).toEqual({
      refused: "some lines of messages.jsonl do not decode to a message",
    });
    expect(
      refusedFor(
        jsonl([...corpus.rows, row("orphan", { ts: at(9), thread_ts: at(1) })])
      )
    ).toEqual({ refused: "some replies in messages.jsonl have no root" });
  });

  test("a second stats file is refused unless replaced on purpose", () => {
    const root = mkdtempSync(join(realpathSync(tmpdir()), "autumn-stats-"));
    try {
      const dir = join(root, ".private");
      const corpus = healthy();
      writePrivate(dir, "messages.jsonl", jsonl(corpus.rows));
      writePrivate(dir, "summary.json", summaryOf(corpus));
      expect(writeStats(dir)).toMatchObject({ path: join(dir, "stats.json") });
      expect(writeStats(dir)).toEqual({
        refused: expect.stringContaining("stats.json already exists"),
      });
      expect(writeStats(dir, true)).toMatchObject({ path: expect.any(String) });
      markReleased(dir);
      expect(() => markReleased(dir)).toThrow(UnsafePrivatePath);
      expect(writeStats(dir)).toEqual({
        refused: expect.stringContaining("stats.json and stats-released"),
      });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("a summary from another export or with edited slices is refused", () => {
    const corpus = healthy();
    const messages = jsonl(corpus.rows);
    expect(statsOfFiles(`${messages}\n`, summaryOf(corpus))).toEqual({
      refused: expect.stringContaining("does not belong"),
    });
    const edited = {
      ...corpus,
      slices: {
        ...corpus.slices,
        roots: { ...corpus.slices.roots, read: corpus.slices.roots.read + 40 },
      },
    };
    expect(statsOfFiles(messages, summaryOf(edited))).toEqual({
      refused: expect.stringContaining("disagree"),
    });
  });
});

describe("release", () => {
  test("a dropped root drops its whole thread and slices count it", () => {
    const s = scrubber();
    const channel = s.channelOf("C01ENG00001");
    const result = release({
      channelOf: new Map([["conv-eng", channel]]),
      kindOf: new Map([[channel, "private"]]),
      messages: [
        message("1733356800.000100", text("root with password hunter2")),
        message("1733356860.000200", text("fine reply"), {
          threadRootId: "1733356800.000100",
        }),
        message("1733356900.000300", text("fine root")),
        message("1733356960.000400", text("fine reply"), {
          threadRootId: "1733356900.000300",
        }),
        message("1733357000.000500", text("dropped reply, password hunter2"), {
          threadRootId: "1733356900.000300",
        }),
      ],
      scrubber: s,
      sensitive,
    });
    expect(result.exported.map(({ text: t }) => t)).toEqual([
      "fine root",
      "fine reply",
    ]);
    expect(result.slices.roots).toEqual({
      read: 2,
      dropped: 1,
      orphaned: 0,
      exported: 1,
    });
    expect(result.slices.replies).toEqual({
      read: 3,
      dropped: 1,
      orphaned: 1,
      exported: 1,
    });
    expect(result.slices.private.read).toBe(5);
    expect(result.slices.public.read).toBe(0);
    expect(result.slices.threads).toEqual({
      read: 2,
      complete: 0,
      partial: 1,
      lost: 1,
    });
  });

  test("the loader drops replies whose root is missing", () => {
    const rows = [
      row("root", { ts: at(0) }),
      row("kept", { ts: at(5), thread_ts: at(0) }),
      row("orphan", { ts: at(9), thread_ts: at(1) }),
    ];
    expect(withoutOrphans(rows).map(({ text: t }) => t)).toEqual([
      "root",
      "kept",
    ]);
  });
});

describe("synthetic drop-rate recipe", () => {
  test("is reproducible and has no orphans in its export", () => {
    const first = syntheticDropRate();
    expect(first.corpus.slackMessages).toBe(23_364);
    expect(first.slices.roots.orphaned).toBe(0);
    expect(
      first.slices.roots.exported + first.slices.replies.exported
    ).toBeLessThan(first.corpus.slackMessages);
    expect(syntheticDropRate().droppedByReleaseCheck).toEqual(
      first.droppedByReleaseCheck
    );
  }, 120_000);
});
