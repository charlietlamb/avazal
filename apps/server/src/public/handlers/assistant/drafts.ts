import { Effect } from "effect";
import { notTracked } from "./tracking";

export const trackingSend = Effect.fail(notTracked()).pipe(
  Effect.withSpan("PublicAssistant.tracking_send")
);
