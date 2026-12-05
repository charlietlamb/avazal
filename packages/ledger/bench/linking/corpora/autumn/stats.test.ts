import { describe, expect, test } from "bun:test";
import { type SchemaAST as AST, Schema } from "effect";
import { syntheticDropRate } from "./drop-rate";
import { release } from "./release";
import { withoutOrphans } from "./row";
import { Stats, statsOf } from "./stats";
import { message, row, scrubber, sensitive, text } from "./test-fixtures";

const at = (seconds: number) => `${1_733_356_800 + seconds}.000100`;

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

const threads = (
  count: number,
  replies: number,
  channel = "channel-aaaaaaaa"
) =>
  Array.from({ length: count }, (_, thread) => [
    row(`root ${thread} ENG-1`, { channel, ts: at(thread * 1000) }),
    ...Array.from({ length: replies }, (_, reply) =>
      row("reply", {
        channel,
        ts: at(thread * 1000 + (reply + 1) * 30),
        thread_ts: at(thread * 1000),
      })
    ),
  ]).flat();

const slices = (exported: number) => {
  const empty = { read: 0, dropped: 0, orphaned: 0, exported: 0 };
  return {
    roots: { ...empty, read: 12, dropped: 2, exported: 10 },
    replies: { ...empty, read: 40, dropped: 3, orphaned: 7, exported: 30 },
    public: { ...empty, read: 52, dropped: 5, orphaned: 7, exported },
    private: { ...empty, read: 3, dropped: 1, exported: 2 },
    shared: empty,
    threads: { read: 12, complete: 9, partial: 1, lost: 2 },
  };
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

  test("every value in a real output is an integer, a ratio or null", () => {
    const stats = statsOf(threads(10, 3), slices(40));
    const values: unknown[] = [];
    const walk = (value: unknown) => {
      if (value !== null && typeof value === "object") {
        for (const inner of Object.values(value)) {
          walk(inner);
        }
      } else {
        values.push(value);
      }
    };
    walk(Schema.encodeSync(Stats)(stats));
    for (const value of values) {
      expect(value === null || typeof value === "number").toBe(true);
    }
    expect(JSON.stringify(stats)).not.toContain("channel-");
    expect(JSON.stringify(stats)).not.toContain("person-");
    expect(JSON.stringify(stats)).not.toContain("ENG-1");
  });

  test("counts and histograms are right and buckets under five are suppressed", () => {
    const stats = statsOf(threads(10, 3), slices(40));
    expect(stats.messages).toBe(40);
    expect(stats.threads).toBe(10);
    expect(stats.roots).toBe(10);
    expect(stats.replies).toBe(30);
    expect(stats.threadReplies).toEqual({
      "0": null,
      "1": null,
      "2-4": 10,
      "5-9": null,
      "10+": null,
    });
    expect(stats.replyLatency["1m-10m"]).toBe(20);
    expect(stats.replyLatency["under-1m"]).toBe(10);
    expect(stats.carryingRate.ticketKey).toBe(0.25);
    expect(stats.carryingRate.otherUrl).toBeNull();
    expect(stats.messagesByChannelKind).toEqual({
      public: 40,
      private: null,
      shared: null,
    });
    expect(stats.drops.roots).toEqual({
      read: 12,
      dropped: null,
      orphaned: null,
      exported: 10,
    });
    expect(stats.drops.replies.orphaned).toBe(7);
    expect(stats.drops.threads).toEqual({
      read: 12,
      complete: 9,
      partial: null,
      lost: null,
    });
  });

  test("a small export is suppressed everywhere", () => {
    const stats = statsOf(threads(1, 2), slices(3));
    expect(stats.messages).toBeNull();
    expect(stats.threads).toBeNull();
    expect(Object.values(stats.carryingRate).every((v) => v === null)).toBe(
      true
    );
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
