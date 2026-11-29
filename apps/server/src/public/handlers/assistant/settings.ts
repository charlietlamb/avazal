import { Effect } from "effect";

export const settingsUpdate = Effect.succeed({}).pipe(
  Effect.withSpan("PublicAssistant.settings_update")
);
