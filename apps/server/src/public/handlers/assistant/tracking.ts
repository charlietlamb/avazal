import { TrackingNotFound } from "@avazal/schema/assistant/tracking";
import { Effect } from "effect";

export const notTracked = () =>
  new TrackingNotFound({ message: "Nothing is tracked on that message yet." });

export const trackingClaim = Effect.fail(notTracked()).pipe(
  Effect.withSpan("PublicAssistant.tracking_claim")
);

export const trackingStart = Effect.fail(notTracked()).pipe(
  Effect.withSpan("PublicAssistant.tracking_start")
);
