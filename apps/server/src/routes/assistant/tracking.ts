import type { TrackingView } from "@avazal/schema/assistant/tracking";
import { Effect } from "effect";

export const listTracking = Effect.succeed<readonly TrackingView[]>([]).pipe(
  Effect.withSpan("AssistantApi.tracking")
);
