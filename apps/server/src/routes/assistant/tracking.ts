import type { ChatMessageRef } from "@avazal/schema/ambient/effects";
import type { TrackingView } from "@avazal/schema/assistant/tracking";
import { CurrentMember } from "@avazal/schema/principal";
import { Effect } from "effect";
import { claimAsk } from "../../assistant/claim-ask";

export const listTracking = Effect.succeed<readonly TrackingView[]>([]).pipe(
  Effect.withSpan("AssistantApi.tracking")
);

export const claimOwed = (ref: ChatMessageRef) =>
  Effect.flatMap(CurrentMember, (member) =>
    claimAsk(member, ref, { signal: true })
  ).pipe(Effect.withSpan("AssistantApi.claimOwed"));
