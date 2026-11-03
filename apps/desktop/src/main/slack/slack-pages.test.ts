import { describe, expect, test } from "bun:test";
import { Chunk, Effect, Option, Stream } from "effect";
import { slackPages } from "./slack-pages";

describe("slack pages", () => {
  test("stops when a cursor comes back around", async () => {
    const nextOf: Record<string, string> = { "": "a", a: "b", b: "a" };
    const pages = await Effect.runPromise(
      slackPages(Option.none(), (cursor) =>
        Effect.succeed({
          at: Option.getOrElse(cursor, () => ""),
          next: Option.some(nextOf[Option.getOrElse(cursor, () => "")] ?? ""),
        })
      ).pipe(Stream.take(10), Stream.runCollect)
    );
    expect(
      Chunk.toReadonlyArray(pages).map((page) => [
        page.at,
        Option.getOrNull(page.next),
      ])
    ).toEqual([
      ["", "a"],
      ["a", "b"],
      ["b", null],
    ]);
  });
});
