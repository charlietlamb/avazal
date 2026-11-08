import { Transient } from "@avazal/schema/providers/errors";
import { Effect, Option, type Stream } from "effect";
import { cursorStream, nextCursor } from "./cursor-stream";

export const cursorPages = <A extends Parameters<typeof nextCursor>[0], E>(
  fetch: (cursor: string | undefined) => Effect.Effect<A, E>
): Stream.Stream<A, E | Transient> =>
  cursorStream({
    start: Option.none(),
    fetch: (cursor) => fetch(Option.getOrUndefined(cursor)),
    next: nextCursor,
    onRepeat: () =>
      Effect.fail(new Transient({ reason: "Slack repeated a page cursor" })),
  });
