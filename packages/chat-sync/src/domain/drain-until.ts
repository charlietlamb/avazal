import type { ChangePage } from "@avazal/chat/chat-provider-types";
import type { ChatProviderError } from "@avazal/chat/errors";
import { Clock, Effect, Option } from "effect";

export const drainUntil = (
  fetch: (
    cursor: Option.Option<string>
  ) => Effect.Effect<ChangePage, ChatProviderError>,
  apply: (page: ChangePage) => Effect.Effect<void>,
  from: Option.Option<string>,
  deadlineMillis: number
) => {
  const step = (
    cursor: Option.Option<string>,
    progressed: boolean
  ): Effect.Effect<Option.Option<string>, ChatProviderError> =>
    fetch(cursor).pipe(
      Effect.flatMap((page) =>
        Effect.zipRight(
          apply(page),
          Option.match(page.next, {
            onNone: () => Effect.succeedNone,
            onSome: (next) =>
              Effect.flatMap(Clock.currentTimeMillis, (now) =>
                now >= deadlineMillis
                  ? Effect.succeedSome(next)
                  : step(Option.some(next), true)
              ),
          })
        )
      ),
      Effect.catchTag("RateLimited", (error) =>
        progressed ? Effect.succeed(cursor) : Effect.fail(error)
      )
    );
  return step(from, false);
};
