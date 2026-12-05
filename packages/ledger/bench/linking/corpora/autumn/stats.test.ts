import { describe, expect, test } from "bun:test";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type SchemaAST as AST, Schema } from "effect";
import { UnsafePrivatePath, writePrivate } from "../../private-files";
import {
  derivable,
  NON_ZERO,
  primaryCells,
  type Rule,
  sum,
} from "./disclosure";
import { syntheticDropRate } from "./drop-rate";
import { CHANNEL_KINDS, type ChannelKind, release } from "./release";
import { contentHash, withoutOrphans } from "./row";
import {
  countsOf,
  disclosedBy,
  MIN_MESSAGES,
  markReleased,
  publishedCells,
  RELATIONS,
  RULE,
  Stats,
  sliceMismatches,
  statsOf,
  statsOfFiles,
  writeStats,
} from "./stats";
import {
  CHANNELS,
  integerAttack,
  jsonl,
  message,
  random,
  row,
  scrubber,
  sensitive,
  solvable,
  text,
} from "./test-fixtures";

const at = (seconds: number) => `${1_733_356_800 + seconds}.000100`;
const stamp = (seconds: number) => `${1_733_400_000 + seconds}.000100`;

interface Post {
  readonly drop?: boolean;
  readonly ticket?: boolean;
}
interface Thread extends Post {
  readonly kind?: ChannelKind;
  readonly replies?: readonly Post[];
}

const bodyOf = ({ drop = false, ticket = false }: Post) =>
  drop ? "password hunter2" : `status update${ticket ? " ABC-12" : ""}`;

const exportOf = (threads: readonly Thread[]) => {
  const s = scrubber();
  const channelOf = (kind: ChannelKind) =>
    s.channelOf(CHANNELS[CHANNEL_KINDS.indexOf(kind)]?.id ?? "");
  const result = release({
    channelOf: new Map(
      CHANNEL_KINDS.map((kind) => [`conv-${kind}`, channelOf(kind)])
    ),
    kindOf: new Map(CHANNEL_KINDS.map((kind) => [channelOf(kind), kind])),
    messages: threads.flatMap((thread, index) => {
      const root = stamp(index * 10_000);
      const conversationId = `conv-${thread.kind ?? "public"}`;
      return [
        message(root, text(bodyOf(thread)), { conversationId }),
        ...(thread.replies ?? []).map((reply, step) =>
          message(
            stamp(index * 10_000 + (step + 1) * 30),
            text(bodyOf(reply)),
            {
              conversationId,
              threadRootId: root,
            }
          )
        ),
      ];
    }),
    scrubber: s,
    sensitive,
  });
  return { rows: result.rows, slices: result.slices };
};

const mustStats = ({ rows, slices }: ReturnType<typeof exportOf>) => {
  const stats = statsOf(rows, slices);
  if (stats === undefined) {
    throw new Error("expected this corpus to be publishable");
  }
  return stats;
};

const leaksOf = ({ rows, slices }: ReturnType<typeof exportOf>) => {
  const stats = statsOf(rows, slices);
  if (stats === undefined) {
    return { stats, check: [], attacker: [] };
  }
  const { publishable, truth } = countsOf(rows, slices);
  return {
    stats,
    check: disclosedBy(stats, rows, slices),
    attacker: solvable(
      truth,
      publishedCells(stats, publishable),
      RELATIONS,
      RULE
    ),
  };
};
const replies = (count: number, post: Post = {}) =>
  Array.from({ length: count }, () => post);

const HISTOGRAM = /^(threadReplies|replyLatency|lengthChars)\./u;
const EXACT: Rule = { base: 1, minCell: RULE.minCell };

const names = (prefix: string, keys: readonly string[]) =>
  keys.map((key) => `${prefix}.${key}`);

const fableThreads: readonly Thread[] = [
  ...Array.from({ length: 30 }, () => ({ ticket: true, replies: replies(1) })),
  ...Array.from({ length: 10 }, () => ({ ticket: true })),
  ...Array.from({ length: 2 }, () => ({
    ticket: true,
    kind: "private" as const,
    replies: replies(1),
  })),
  { ticket: true, replies: replies(3) },
  ...Array.from({ length: 8 }, () => ({})),
  { drop: true, replies: replies(2) },
];
const fableShaped = () => exportOf(fableThreads);

const solShaped = () =>
  exportOf([
    ...Array.from({ length: 6 }, () => ({ ticket: true })),
    { ticket: true, replies: [{}] },
    { ticket: true, kind: "private" as const },
    { drop: true },
  ]);

const bigCorpus = () =>
  exportOf(
    Array.from({ length: Math.ceil(MIN_MESSAGES / 4) + 10 }, (_, index) => ({
      ticket: index % 3 === 0,
      drop: index % 50 === 0,
      replies: replies(3, { ticket: index % 7 === 0 }),
    }))
  );

const summaryOf = ({ rows, slices }: ReturnType<typeof exportOf>) =>
  JSON.stringify({ sha256: contentHash(jsonl(rows)), slices });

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
  test("the schema has numbers and nulls only, no free text", () => {
    expect(new Set(leafTypes(Stats.ast))).toEqual(
      new Set(["Literal", "NumberKeyword"])
    );
    expect(
      literalsOf(Stats.ast).every((v) => v === null || typeof v === "number")
    ).toBe(true);
  });

  test("published counts are right and every relation holds", () => {
    const corpus = exportOf([
      ...Array.from({ length: 30 }, () => ({
        ticket: true,
        replies: replies(3),
      })),
      ...Array.from({ length: 6 }, () => ({ drop: true, replies: replies(1) })),
    ]);
    const { stats, check, attacker } = leaksOf(corpus);
    expect(check).toEqual([]);
    expect(attacker).toEqual([]);
    expect(stats?.messages).toBe(120);
    expect(stats?.threads).toBe(30);
    expect(stats?.replies).toBe(90);
    expect(stats?.threadReplies["2-4"]).toBe(30);
    expect(stats?.replyLatency).toMatchObject({ "under-1m": 30, "1m-10m": 60 });
    expect(stats?.carrying.ticketKey).toBe(30);
    expect(stats?.drops.roots).toEqual({ read: 35, dropped: 5 });
    expect(stats?.drops.replies).toEqual({
      read: 95,
      dropped: null,
      orphaned: 5,
    });
    expect(stats?.drops.threads.lost).toBe(5);
    const text = JSON.stringify(stats);
    for (const leaked of ["channel-", "person-", "ABC-12", "status"]) {
      expect(text).not.toContain(leaked);
    }
  });

  test("Sol's nine-row case: no blank is recoverable from totals or complements", () => {
    const corpus = solShaped();
    expect(corpus.rows).toHaveLength(9);
    const { publishable, truth } = countsOf(corpus.rows, corpus.slices);
    expect(
      solvable(truth, primaryCells(truth, publishable, EXACT), RELATIONS, EXACT)
    ).toEqual(
      expect.arrayContaining([
        "replies",
        "drops.roots.dropped",
        "hidden.notCarrying.ticketKey",
      ])
    );
    const { check, attacker } = leaksOf(corpus);
    expect(check).toEqual([]);
    expect(attacker).toEqual([]);
  });

  test("a count whose complement is under five is not published", () => {
    const { stats, check, attacker } = leaksOf(
      exportOf([
        ...Array.from({ length: 20 }, () => ({
          ticket: true,
          replies: replies(2, { ticket: true }),
        })),
        {},
        {},
      ])
    );
    expect(stats?.messages).toBe(60);
    expect(stats?.carrying.ticketKey).toBeNull();
    expect(check).toEqual([]);
    expect(attacker).toEqual([]);
  });

  test("random small exports: no suppressed cell can be solved", () => {
    const next = random(47_659);
    for (let round = 0; round < 25; round++) {
      const threads = Array.from(
        { length: 3 + Math.floor(next() * 14) },
        (): Thread => ({
          kind: CHANNEL_KINDS[Math.floor(next() * 3)],
          drop: next() < 0.15,
          ticket: next() < 0.7,
          replies: Array.from({ length: Math.floor(next() * 5) }, () => ({
            drop: next() < 0.15,
            ticket: next() < 0.3,
          })),
        })
      );
      const corpus = exportOf(threads);
      const { stats, check, attacker } = leaksOf(corpus);
      const { publishable, truth } = countsOf(corpus.rows, corpus.slices);
      const integer =
        stats &&
        integerAttack(
          truth,
          publishedCells(stats, publishable),
          RELATIONS,
          RULE
        );
      expect({ round, check, attacker, integer }).toEqual({
        round,
        check: [],
        attacker: [],
        integer: stats && { nonZero: false, pinned: [] },
      });
    }
  }, 180_000);

  test("both auditors' differencing attacks recover no blank", () => {
    const attacks = [
      sum("messages", ["threads", "replies"]),
      sum("messages", names("messagesByChannelKind", CHANNEL_KINDS)),
      sum("drops.roots.read", ["drops.roots.dropped", "threads"]),
      sum("drops.public.read", [
        "drops.public.dropped",
        "drops.public.orphaned",
        "messagesByChannelKind.public",
      ]),
      sum("messages", ["carrying.ticketKey", "hidden.notCarrying.ticketKey"]),
      ...RELATIONS.filter(({ terms }) =>
        terms.some(([name]) => HISTOGRAM.test(name))
      ),
      RELATIONS.find(({ terms }) =>
        terms.some(([name]) => name === "drops.private.read")
      ),
    ].filter((relation) => relation !== undefined);
    for (const corpus of [fableShaped(), solShaped()]) {
      const { publishable, truth } = countsOf(corpus.rows, corpus.slices);
      const primaryOnly = primaryCells(truth, publishable, EXACT);
      expect(
        attacks.some(
          (attack) => solvable(truth, primaryOnly, [attack], EXACT).length > 0
        )
      ).toBe(true);
      const stats = statsOf(corpus.rows, corpus.slices);
      const cells = stats && publishedCells(stats, publishable);
      for (const attack of cells ? attacks : []) {
        expect(solvable(truth, cells ?? {}, [attack], RULE)).toEqual([]);
      }
    }
    expect(statsOf(fableShaped().rows, fableShaped().slices)).toBeDefined();
  });

  test("a structural zero and a small count both stay unresolved", () => {
    const corpus = fableShaped();
    const { stats, attacker } = leaksOf(corpus);
    expect(stats?.messagesByChannelKind.shared).toBeNull();
    expect(stats?.messagesByChannelKind.private).toBeNull();
    expect(attacker).toEqual([]);
  });

  test("rounding hides most of a one-thread difference between two runs", () => {
    const before = fableShaped();
    const after = exportOf([
      ...fableThreads,
      { ticket: true, replies: replies(2) },
    ]);
    const changed = (rule: Rule) => {
      const cellsOf = (corpus: ReturnType<typeof exportOf>) => {
        const { publishable, truth } = countsOf(corpus.rows, corpus.slices);
        return primaryCells(truth, publishable, rule);
      };
      const [first, second] = [cellsOf(before), cellsOf(after)];
      return Object.keys(first).filter((name) => first[name] !== second[name]);
    };
    expect(changed(RULE).length).toBeLessThan(changed(EXACT).length);
  });

  test("the schema refuses small, fractional, unrounded and absurd counts", () => {
    const valid = Schema.encodeSync(Stats)(mustStats(fableShaped()));
    for (const bad of [3, 12.5, 12, 1_733_356_800]) {
      expect(
        Schema.decodeUnknownEither(Stats)({ ...valid, messages: bad })._tag
      ).toBe("Left");
    }
  });

  test("a corpus under the minimum writes nothing but the reason", () => {
    const small = exportOf([{ ticket: true, replies: replies(3) }]);
    expect(statsOfFiles(jsonl(small.rows), summaryOf(small))).toEqual({
      refused: expect.stringContaining("fewer than"),
    });
  });

  test("a corpus over the minimum writes a checked file", () => {
    const corpus = bigCorpus();
    const result = statsOfFiles(jsonl(corpus.rows), summaryOf(corpus));
    expect("json" in result).toBe(true);
    if ("json" in result) {
      expect(JSON.parse(result.json).schemaVersion).toBe(2);
    }
  }, 60_000);

  test("Sol's 1,024-row case: published totals never prove a non-public message", () => {
    const corpus = exportOf([
      ...Array.from({ length: 255 }, () => ({ replies: replies(3) })),
      { kind: "private" as const, replies: replies(3) },
    ]);
    expect(corpus.rows).toHaveLength(1024);
    const { publishable, truth } = countsOf(corpus.rows, corpus.slices);
    expect(
      derivable(truth, primaryCells(truth, publishable, RULE), RELATIONS, RULE)
    ).toContain(NON_ZERO);
    const stats = mustStats(corpus);
    const cells = publishedCells(stats, publishable);
    expect(derivable(truth, cells, RELATIONS, RULE)).toEqual([]);
    expect(integerAttack(truth, cells, RELATIONS, RULE)).toEqual({
      nonZero: false,
      pinned: [],
    });
    const allPublic = mustStats(
      exportOf(Array.from({ length: 256 }, () => ({ replies: replies(3) })))
    );
    expect(allPublic.messagesByChannelKind.public).toBe(1025);
  }, 120_000);

  test("slices that contradict the rows are refused, however consistent", () => {
    const corpus = bigCorpus();
    const messages = jsonl(corpus.rows);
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
    expect(statsOfFiles(messages, summaryOf(edited))).toEqual({
      refused: expect.stringContaining("roots.exported"),
    });
  });

  test("undecodable lines and rootless replies are refused, not skipped", () => {
    const corpus = bigCorpus();
    const refusedFor = (messages: string) =>
      statsOfFiles(
        messages,
        JSON.stringify({ sha256: contentHash(messages), slices: corpus.slices })
      );
    expect(refusedFor(`${jsonl(corpus.rows)}not json\n`)).toEqual({
      refused: "1 lines of messages.jsonl do not decode to a message",
    });
    expect(
      refusedFor(jsonl([...corpus.rows, row("bad", { ts: "yesterday" })]))
    ).toEqual({
      refused: "1 lines of messages.jsonl do not decode to a message",
    });
    expect(
      refusedFor(
        jsonl([...corpus.rows, row("orphan", { ts: at(9), thread_ts: at(1) })])
      )
    ).toEqual({ refused: "1 replies in messages.jsonl have no root" });
  });

  test("a second stats file is refused unless replaced on purpose", () => {
    const root = mkdtempSync(join(realpathSync(tmpdir()), "autumn-stats-"));
    try {
      const dir = join(root, ".private");
      const corpus = bigCorpus();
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
  }, 120_000);

  test("a summary from another export or with edited slices is refused", () => {
    const corpus = bigCorpus();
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
  }, 60_000);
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
