import { describe, expect, test } from "bun:test";
import { Chunk, Effect, Option, Stream } from "effect";
import { collectPages, slackPages } from "./slack-pages";

const nextOf: Record<string, string> = { "": "a", a: "b", b: "a" };

const cycling = (cursor: Option.Option<string>) => {
  const at = Option.getOrElse(cursor, () => "");
  return Effect.succeed({
    at,
    items: [at],
    next: Option.some(nextOf[at] ?? ""),
  });
};

describe("slack pages", () => {
  test("stops when a cursor comes back around", async () => {
    const pages = await Effect.runPromise(
      slackPages(Option.none(), cycling).pipe(
        Stream.take(10),
        Stream.runCollect
      )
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

  test("a repeated cursor is reported as an incomplete listing", async () => {
    const listing = await Effect.runPromise(
      collectPages(Option.none(), cycling, 10)
    );
    expect(listing).toEqual({ items: ["", "a", "b"], complete: false });
  });

  test("a listing that ends on its own is complete", async () => {
    const listing = await Effect.runPromise(
      collectPages(
        Option.none(),
        (cursor) =>
          Effect.succeed({
            items: [Option.getOrElse(cursor, () => "")],
            next: Option.isNone(cursor) ? Option.some("a") : Option.none(),
          }),
        10
      )
    );
    expect(listing).toEqual({ items: ["", "a"], complete: true });
  });
});
