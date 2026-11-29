import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import type { AgentUnavailable } from "@avazal/schema/ambient/triggers/errors";
import {
  TrackingNotFound,
  type TrackingView,
} from "@avazal/schema/assistant/tracking";
import type { ConversationId } from "@avazal/schema/chat/ids";
import type { DefaultAgent } from "@avazal/schema/chat/messages/saved";
import type { Member } from "@avazal/schema/principal";
import { Context, type DateTime, Effect, Layer, type Option } from "effect";

export type TrackingLink =
  | { readonly runId: AgentRunId }
  | { readonly pullRequestUrl: string }
  | { readonly linearIssueId: string };

export interface TrackingShape {
  readonly claim: (
    actor: Member,
    ref: MessageRef,
    options: { readonly signal: boolean }
  ) => Effect.Effect<TrackingView, TrackingNotFound>;
  readonly link: (
    actor: Member,
    ref: MessageRef,
    link: TrackingLink
  ) => Effect.Effect<TrackingView, TrackingNotFound>;
  readonly list: (
    viewer: Member,
    conversationId: Option.Option<ConversationId>
  ) => Effect.Effect<readonly TrackingView[]>;
  readonly shipped: (
    ref: MessageRef,
    at: DateTime.Utc
  ) => Effect.Effect<TrackingView, TrackingNotFound>;
  readonly startRun: (
    actor: Member,
    ref: MessageRef,
    agent: Option.Option<DefaultAgent>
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

const untracked = Effect.fail(
  new TrackingNotFound({ message: "Nothing is tracked on that message yet." })
);

export const TrackingNoop = Layer.succeed(
  Tracking,
  Tracking.of({
    claim: () => untracked,
    link: () => untracked,
    list: () => Effect.succeed([]),
    shipped: () => untracked,
    startRun: () => untracked,
    told: () => untracked,
  })
);
