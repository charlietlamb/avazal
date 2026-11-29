import { CurrentMember } from "@avazal/schema/principal";
import type { TrackingClaimInput } from "@avazal/schema/public/assistant";
import { Effect } from "effect";
import { claimAsk, notTracked } from "../../../assistant/claim-ask";

export const trackingClaim = ({ signal, ...ref }: TrackingClaimInput) =>
  Effect.flatMap(CurrentMember, (member) =>
    claimAsk(member, ref, { signal })
  ).pipe(Effect.withSpan("PublicAssistant.tracking_claim"));

export const trackingStart = Effect.fail(notTracked()).pipe(
  Effect.withSpan("PublicAssistant.tracking_start")
);
