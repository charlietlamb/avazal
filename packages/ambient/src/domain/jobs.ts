import { AskAction } from "@avazal/schema/agents/runs/events";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { MessageRef } from "@avazal/schema/ambient/classification";
import { ReceiptId } from "@avazal/schema/ambient/effects";
import { Fired } from "@avazal/schema/ambient/triggers/fired";
import { TriggerDraft } from "@avazal/schema/ambient/triggers/trigger";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { Member, OrganizationId, UserId } from "@avazal/schema/principal";
import { EmojiName } from "@avazal/schema/slack/ids";
import { LinksShared } from "@avazal/schema/slack/links";
import { Match, Schema } from "effect";

export const RefreshHome = Schema.TaggedStruct("RefreshHome", {
  userId: UserId,
  change: Schema.optional(Schema.String),
  opened: Schema.optional(ChatWorkspaceId),
});
export type RefreshHome = typeof RefreshHome.Type;

export const RunAssistantCall = Schema.TaggedStruct("RunAssistantCall", {
  actor: Member,
  action: AskAction,
  clickId: Schema.optional(Schema.String),
});
export type RunAssistantCall = typeof RunAssistantCall.Type;

export const RunReaction = Schema.TaggedStruct("RunReaction", {
  userId: UserId,
  organizationId: OrganizationId,
  ref: MessageRef,
  emoji: EmojiName,
  added: Schema.Boolean,
  at: Schema.DateTimeUtc,
});
export type RunReaction = typeof RunReaction.Type;

export const DeliverNotice = Schema.TaggedStruct("DeliverNotice", {
  receiptId: ReceiptId,
});
export type DeliverNotice = typeof DeliverNotice.Type;

export const FireTrigger = Schema.TaggedStruct("FireTrigger", {
  triggerId: TriggerId,
  fired: Fired,
  nativeRevision: Schema.optional(Schema.Int),
});
export type FireTrigger = typeof FireTrigger.Type;

export const TriggerTick = Schema.TaggedStruct("TriggerTick", {});
export type TriggerTick = typeof TriggerTick.Type;

export const TrackRun = Schema.TaggedStruct("TrackRun", {
  organizationId: OrganizationId,
  runId: AgentRunId,
  seq: Schema.Int,
});
export type TrackRun = typeof TrackRun.Type;

export const DescribeStep = Schema.Union(
  Schema.TaggedStruct("Describe", { text: Schema.String }),
  Schema.TaggedStruct("Save", { draft: TriggerDraft })
);
export type DescribeStep = typeof DescribeStep.Type;

export const DescribeInDm = Schema.TaggedStruct("DescribeInDm", {
  actor: Member,
  workspaceId: ChatWorkspaceId,
  userExternalId: ExternalId,
  channel: ExternalId,
  ts: ExternalId,
  step: DescribeStep,
  clickId: Schema.optional(Schema.String),
});
export type DescribeInDm = typeof DescribeInDm.Type;

export const RouteRun = Schema.TaggedStruct("RouteRun", {
  organizationId: OrganizationId,
  runId: AgentRunId,
  seq: Schema.Int,
});
export type RouteRun = typeof RouteRun.Type;

export const UnfurlLinks = Schema.TaggedStruct("UnfurlLinks", {
  organizationId: OrganizationId,
  workspaceId: ChatWorkspaceId,
  shared: LinksShared,
});
export type UnfurlLinks = typeof UnfurlLinks.Type;

export const AmbientJob = Schema.Union(
  RefreshHome,
  RunAssistantCall,
  RunReaction,
  DeliverNotice,
  FireTrigger,
  TriggerTick,
  TrackRun,
  DescribeInDm,
  RouteRun,
  UnfurlLinks
);
export type AmbientJob = typeof AmbientJob.Type;

export const isAmbientJob = Schema.is(AmbientJob);

export const ambientGroupOf = Match.typeTags<AmbientJob>()({
  RefreshHome: ({ userId }) => `home:${userId}`,
  RunAssistantCall: ({ actor }) => `assistant:${actor.userId}`,
  RunReaction: ({ userId }) => `assistant:${userId}`,
  DeliverNotice: ({ receiptId }) => `notice:${receiptId}`,
  FireTrigger: ({ triggerId }) => `${triggerId}`,
  TriggerTick: () => "trigger-tick",
  TrackRun: ({ runId }) => `run:${runId}`,
  DescribeInDm: ({ actor }) => `assistant:${actor.userId}`,
  RouteRun: ({ runId }) => `run:${runId}`,
  UnfurlLinks: ({ workspaceId }) => `unfurl:${workspaceId}`,
});

const TICK_MS = 60_000;
export const HOME_BUCKET_MS = 10_000;

const bucketOf = (nowMillis: number, size: number) =>
  Math.floor(nowMillis / size);

const encodeAction = Schema.encodeSync(Schema.parseJson(AskAction));
const encodeRef = Schema.encodeSync(Schema.parseJson(MessageRef));

export interface AmbientDedup {
  readonly delaySeconds?: number;
  readonly id: string;
}

const homeDedupOf = (job: RefreshHome, nowMillis: number): AmbientDedup => {
  const bucket = bucketOf(nowMillis, HOME_BUCKET_MS);
  return job.opened === undefined
    ? {
        id: `home:${job.userId}:${bucket}`,
        delaySeconds: ((bucket + 1) * HOME_BUCKET_MS - nowMillis) / 1000,
      }
    : { id: `home:${job.userId}:opened:${bucket}` };
};

export const ambientDedupOf = (
  job: AmbientJob,
  nowMillis: number,
  digest: (key: string) => string
): AmbientDedup => {
  switch (job._tag) {
    case "DeliverNotice":
      return { id: job.receiptId };
    case "RefreshHome":
      return homeDedupOf(job, nowMillis);
    case "FireTrigger":
      if (job.nativeRevision !== undefined) {
        const identity =
          job.fired._tag === "Due"
            ? job.fired.slot.getTime()
            : [job.fired.conversationId, job.fired.messageId];
        return {
          id: digest(
            JSON.stringify([
              "native",
              job.triggerId,
              job.nativeRevision,
              identity,
            ])
          ),
        };
      }
      return {
        id:
          job.fired._tag === "Due"
            ? `${job.triggerId}:${job.fired.slot.getTime()}`
            : digest(
                `${job.triggerId}:${job.fired.conversationId}:${job.fired.messageId}`
              ),
      };
    case "TriggerTick":
      return { id: `tick:${bucketOf(nowMillis, TICK_MS)}` };
    case "RunAssistantCall":
      return {
        id: digest(
          [job.actor.userId, encodeAction(job.action), job.clickId]
            .filter((part) => part !== undefined)
            .join(":")
        ),
      };
    case "RunReaction":
      return {
        id: digest(
          `${job.userId}:${encodeRef(job.ref)}:${job.emoji}:${job.added}:${job.at.epochMillis}`
        ),
      };
    case "TrackRun":
      return { id: `track:${job.runId}:${job.seq}` };
    case "DescribeInDm":
      return {
        id: digest(
          [
            "dm",
            job.actor.userId,
            job.channel,
            job.ts,
            job.step._tag,
            job.step._tag === "Save" ? undefined : job.clickId,
          ]
            .filter((part) => part !== undefined)
            .join(":")
        ),
      };
    case "RouteRun":
      return { id: `route:${job.runId}:${job.seq}` };
    case "UnfurlLinks":
      return {
        id: digest(
          `unfurl:${job.workspaceId}:${job.shared.unfurlId ?? `${job.shared.channel}:${job.shared.messageTs}`}`
        ),
      };
    default:
      return job satisfies never;
  }
};
