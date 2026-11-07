import { cursorStream } from "@avazal/slack/transport/cursor-stream";
import { Chunk, Effect, Option, Stream } from "effect";

interface Paged {
  readonly next: Option.Option<string>;
}

export const slackPages = <P extends Paged, E, R>(
  start: Option.Option<string>,
  fetch: (cursor: Option.Option<string>) => Effect.Effect<P, E, R>
): Stream.Stream<P, E, R> =>
  cursorStream({
    start,
    fetch,
    next: (page) => page.next,
    onRepeat: (page) => Effect.succeed({ ...page, next: Option.none() }),
  });

export const collectPages = <A, E, R>(
  start: Option.Option<string>,
  fetch: (
    cursor: Option.Option<string>
  ) => Effect.Effect<{ readonly items: readonly A[] } & Paged, E, R>,
  maxPages: number
) =>
  cursorStream({
    start,
    fetch,
    next: (page) => page.next,
    onRepeat: Effect.succeed,
  }).pipe(
    Stream.take(maxPages),
    Stream.runCollect,
    Effect.map((chunk) => {
      const pages = Chunk.toReadonlyArray(chunk);
      return {
        items: pages.flatMap((page) => page.items),
        complete: pages.at(-1)?.next._tag === "None",
      };
    })
  );
