import { Effect } from "effect";

export const owedList = Effect.succeed({ items: [], nextCursor: null }).pipe(
  Effect.withSpan("PublicAssistant.owed_list")
);

export const owedMark = Effect.succeed({}).pipe(
  Effect.withSpan("PublicAssistant.owed_mark")
);
