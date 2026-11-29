import { Tracking } from "@avazal/ambient/services/assistant/tracking";
import type { ChatMessageRef } from "@avazal/schema/ambient/effects";
import { CurrentMember } from "@avazal/schema/principal";
import { Effect } from "effect";
import { claimAsk } from "../../assistant/claim-ask";

export const listTracking = Effect.flatMap(
  Effect.zip(CurrentMember, Tracking),
  ([member, tracking]) => tracking.list(member)
).pipe(Effect.withSpan("AssistantApi.tracking"));

export const claimOwed = (ref: ChatMessageRef) =>
  Effect.flatMap(CurrentMember, (member) =>
    claimAsk(member, ref, { signal: true })
  ).pipe(Effect.withSpan("AssistantApi.claimOwed"));
