import { DateTime, Duration, Effect, Option } from "effect";

export const dueIn = (at: Date | null, offsetMs = 0) =>
  DateTime.nowAsDate.pipe(
    Effect.map((now) =>
      Option.fromNullable(at).pipe(
        Option.map((due) =>
          Duration.millis(Math.max(0, due.getTime() + offsetMs - now.getTime()))
        )
      )
    )
  );
