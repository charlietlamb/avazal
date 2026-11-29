import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import type { AgentUnavailable } from "@avazal/schema/ambient/triggers/errors";
import type {
  TrackingNotFound,
  TrackingView,
} from "@avazal/schema/assistant/tracking";
import type { Member } from "@avazal/schema/principal";
import { Context, type DateTime, type Effect, type Option } from "effect";

export type TrackingLink =
  | { readonly runId: AgentRunId }
  | { readonly pullRequestUrl: string };

export interface TrackingShape {
  readonly claim: (
    actor: Member,
    ref: MessageRef,
    options: { readonly signal: boolean }
  ) => Effect.Effect<TrackingView, TrackingNotFound>;
  readonly link: (
    ref: MessageRef,
    link: TrackingLink
  ) => Effect.Effect<TrackingView, TrackingNotFound>;
  readonly list: (viewer: Member) => Effect.Effect<readonly TrackingView[]>;
  readonly shipped: (
    ref: MessageRef,
    at: DateTime.Utc
  ) => Effect.Effect<TrackingView, TrackingNotFound>;
  readonly startRun: (
    actor: Member,
    ref: MessageRef,
    agent: Option.Option<string>
  ) => Effect.Effect<TrackingView, TrackingNotFound | AgentUnavailable>;
  readonly told: (
    ref: MessageRef,
    draftId: string
  ) => Effect.Effect<TrackingView, TrackingNotFound>;
}

export class Tracking extends Context.Tag("@avazal/ambient/Tracking")<
  Tracking,
  TrackingShape
>() {}
