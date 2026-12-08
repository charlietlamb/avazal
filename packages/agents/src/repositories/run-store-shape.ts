import type { CaptainSnapshot } from "@avazal/harnesses/schema/harness";
import type { Envelope, RunEvent } from "@avazal/schema/agents/runs/events";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type {
  RouteDelivery,
  RunView,
  TriggerCause,
} from "@avazal/schema/agents/runs/run";
import type { RunOverlap } from "@avazal/schema/ambient/triggers/errors";
import type { RunMatch } from "@avazal/schema/ambient/triggers/fired";
import type { ReportRoute } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import type { ConversationId } from "@avazal/schema/chat/ids";
import type { Member, RunApprovals } from "@avazal/schema/principal";
import type { ThreadReply } from "@avazal/triggers/runs/run-replies";
import type { WatchedRunsShape } from "@avazal/triggers/runs/watched-runs";
import { Data, type Effect, type Option } from "effect";
import type { RunRow } from "./run-rows";
import type { RunTx } from "./run-store-context";

export interface Appended {
  readonly event: RunEvent;
  readonly key: string | null;
}

export type NewRun = Omit<
  RunRow,
  | "lastSeq"
  | "watch"
  | "leaseOwner"
  | "leaseUntil"
  | "createdAt"
  | "updatedAt"
  | "reply"
  | "triggerId"
  | "preapproved"
  | "places"
  | "reads"
  | "routes"
  | "outcome"
  | "deliveries"
  | "triggerCause"
  | "match"
  | "captain"
  | "threadKey"
  | "model"
  | "modelFallback"
> &
  Partial<Pick<RunRow, "model" | "modelFallback">> & {
    readonly captain?: CaptainSnapshot | null;
  };

export interface StartSnapshot extends RunApprovals {
  readonly routes?: readonly ReportRoute[];
}

export interface RunThread {
  readonly connectionId: string;
  readonly conversationId: ConversationId;
  readonly organizationId: string;
  readonly threadRootId: string;
  readonly userId: string;
}

export interface RunQuota {
  readonly cause: TriggerCause;
  readonly hourly?: { readonly limit: number; readonly since: Date };
  readonly limit: number;
  readonly match?: RunMatch;
  readonly overlap?: boolean;
  readonly since: Date;
  readonly thread?: string;
  readonly triggerId: TriggerId;
}

export class DailyRunLimit extends Data.TaggedError("DailyRunLimit") {}
export class HourlyRunLimit extends Data.TaggedError("HourlyRunLimit") {}

export type RunRef = Pick<RunRow, "id" | "organizationId">;
export type LockedRun = Pick<RunRow, "state" | "requesterUserId">;
export type PlanAppend<A> = (
  tx: RunTx,
  run: LockedRun
) => Promise<{ readonly value: A; readonly take: number }>;

export interface RunStoreShape extends WatchedRunsShape {
  readonly appendLocked: <A>(
    row: RunRef,
    events: readonly Appended[],
    plan: PlanAppend<A>
  ) => Effect.Effect<A | undefined>;
  readonly append: (
    row: Pick<RunRow, "id" | "organizationId">,
    events: readonly Appended[],
    cursor?: Option.Option<string>
  ) => Effect.Effect<readonly Envelope[]>;
  readonly attach: (
    runId: string,
    external: { readonly id: string; readonly url: string | null }
  ) => Effect.Effect<void>;
  readonly create: (run: NewRun) => Effect.Effect<Option.Option<RunRow>>;
  readonly createWithin: (
    run: NewRun,
    quota: RunQuota,
    approvals?: StartSnapshot
  ) => Effect.Effect<
    Option.Option<RunRow>,
    DailyRunLimit | HourlyRunLimit | RunOverlap
  >;
  readonly events: (
    organizationId: string,
    runId: string,
    after: number
  ) => Effect.Effect<readonly Envelope[]>;
  readonly eventsOf: (
    organizationId: string,
    runIds: readonly AgentRunId[]
  ) => Effect.Effect<ReadonlyMap<string, readonly Envelope[]>>;
  readonly find: (
    member: Member,
    runId: AgentRunId
  ) => Effect.Effect<Option.Option<RunRow>>;
  readonly inThread: (
    thread: RunThread
  ) => Effect.Effect<Option.Option<RunRow>>;
  readonly linked: (
    organizationId: string,
    harness: string,
    externalId: string
  ) => Effect.Effect<readonly RunRow[]>;
  readonly list: (member: Member) => Effect.Effect<readonly RunView[]>;
  readonly listForTriggers: (
    organizationId: string,
    triggerIds: readonly TriggerId[]
  ) => Effect.Effect<readonly RunView[]>;
  readonly recentPullRequests: (
    member: Member,
    runId: AgentRunId
  ) => Effect.Effect<readonly string[]>;
  readonly recordDeliveries: (
    runId: string,
    deliveries: readonly RouteDelivery[]
  ) => Effect.Effect<void>;
  readonly reply: (runId: string, reply: ThreadReply) => Effect.Effect<void>;
  readonly row: (runId: string) => Effect.Effect<Option.Option<RunRow>>;
  readonly rowsOf: (
    organizationId: string,
    runIds: readonly AgentRunId[]
  ) => Effect.Effect<readonly RunRow[]>;
  readonly stop: (runId: string) => Effect.Effect<void>;
  readonly touch: (
    organizationId: string,
    harness: string,
    externalId: string,
    at: Date
  ) => Effect.Effect<boolean>;
  readonly wake: (runId: string) => Effect.Effect<void>;
}
