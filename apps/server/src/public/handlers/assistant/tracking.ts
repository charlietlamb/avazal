import { CurrentMember } from "@avazal/schema/principal";
import type {
  TrackingClaimInput,
  TrackingStartInput,
} from "@avazal/schema/public/assistant";
import { Effect, Option } from "effect";
import { claimAsk, startAsk } from "../../../assistant/claim-ask";

export const trackingClaim = ({ signal, ...ref }: TrackingClaimInput) =>
  Effect.flatMap(CurrentMember, (member) =>
    claimAsk(member, ref, { signal })
  ).pipe(Effect.withSpan("PublicAssistant.tracking_claim"));

export const trackingStart = ({ agent, ...ref }: TrackingStartInput) =>
  Effect.flatMap(CurrentMember, (member) =>
    startAsk(member, ref, Option.some(agent))
  ).pipe(Effect.withSpan("PublicAssistant.tracking_start"));
