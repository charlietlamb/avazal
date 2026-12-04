import { describe, expect, test } from "bun:test";
import { Chunk, Effect, Stream } from "effect";
import { parseSse, sseBlocks } from "../src/schema/sse";

const blocks = (chunks: readonly string[]) =>
  Effect.runPromise(
    Stream.fromIterable(chunks).pipe(
      Stream.encodeText,
      sseBlocks,
      Stream.runCollect,
      Effect.map(Chunk.toArray)
    )
  );

describe("sseBlocks", () => {
  const body = "data: a\r\n\r\nevent: b\rdata: é😀\r\rdata: c\n\n";
  const expected = ["data: a", "event: b\ndata: é😀", "data: c"];

  test("splits on LF, CRLF and lone CR", async () => {
    expect(await blocks([body])).toEqual(expected);
  });

  test("gives the same blocks however the bytes are chunked", async () => {
    const cuts = Array.from({ length: body.length - 1 }, (_, i) => i + 1);
    for (const cut of cuts.filter((at) => body.slice(0, at).isWellFormed())) {
      expect(await blocks([body.slice(0, cut), body.slice(cut)])).toEqual(
        expected
      );
    }
    expect(await blocks([...body])).toEqual(expected);
    expect(await blocks(["data: a\n\n", "\ndata: b\n\n"])).toEqual([
      "data: a",
      "\ndata: b",
    ]);
  });

  test("reads a large frame in small chunks quickly", async () => {
    const frame = `data: ${"x".repeat(1_000_000)}\n\n`;
    const chunks = Array.from({ length: frame.length / 64 + 1 }, (_, index) =>
      frame.slice(index * 64, (index + 1) * 64)
    );
    const started = performance.now();
    expect((await blocks(chunks)).length).toBe(1);
    expect(performance.now() - started).toBeLessThan(2000);
  });
});

describe("parseSse", () => {
  test("an empty event name means message", () => {
    expect(parseSse("event:\ndata: x")).toEqual({
      event: "message",
      id: null,
      data: "x",
    });
  });
});
