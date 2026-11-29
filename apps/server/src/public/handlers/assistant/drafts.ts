import { Effect } from "effect";
import { notTracked } from "../../../assistant/claim-ask";

export const trackingSend = Effect.fail(notTracked()).pipe(
  Effect.withSpan("PublicAssistant.tracking_send")
);
