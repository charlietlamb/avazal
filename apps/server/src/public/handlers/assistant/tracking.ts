import {
  Tracking,
  type TrackingLink,
} from "@avazal/ambient/services/assistant/tracking";
import type { TrackingLinkTarget } from "@avazal/schema/assistant/tracking";
import { CurrentMember } from "@avazal/schema/principal";
import type {
  TrackingClaimInput,
  TrackingLinkInput,
  TrackingStartInput,
} from "@avazal/schema/public/assistant";
import { Effect, Option } from "effect";
import { asViewer, claimAsk, startAsk } from "../../../assistant/claim-ask";

export const trackingClaim = ({ signal, ...ref }: TrackingClaimInput) =>
  Effect.flatMap(CurrentMember, (member) =>
    claimAsk(member, ref, { signal })
  ).pipe(Effect.withSpan("PublicAssistant.tracking_claim"));

const linkOf = (link: TrackingLinkTarget): TrackingLink =>
  link._tag === "Issue"
    ? { linearIssueId: link.objectRef.identifier }
    : { pullRequestUrl: link.url };

export const trackingLink = ({ link, ...ref }: TrackingLinkInput) =>
  Effect.flatMap(CurrentMember, (member) =>
    asViewer(member, ref, (message) =>
      Effect.flatMap(Tracking, (tracking) =>
        tracking.link(message, linkOf(link))
      )
    )
  ).pipe(Effect.withSpan("PublicAssistant.tracking_link"));

export const trackingStart = ({ agent, ...ref }: TrackingStartInput) =>
  Effect.flatMap(CurrentMember, (member) =>
    startAsk(member, ref, Option.some(agent))
  ).pipe(Effect.withSpan("PublicAssistant.tracking_start"));
