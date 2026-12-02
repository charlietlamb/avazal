import type { Envelope, RunEvent } from "@avazal/schema/agents/runs/events";
import type { CaptainSnapshot } from "@avazal/schema/agents/runs/harness";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type {
  RouteDelivery,
  RunView,
  TriggerCause,
} from "@avazal/schema/agents/runs/run";
import type { RunOverlap } from "@avazal/schema/ambient/triggers/errors";
import type { RunMatch } from "@avazal/schema/ambient/triggers/fired";
import type { GitHubMerge } from "@avazal/schema/ambient/triggers/native-event";
import type { GitHubNativeSelection } from "@avazal/schema/ambient/triggers/native-github";
import type { SlackNativeInput } from "@avazal/schema/ambient/triggers/native-slack";
import type { ReportRoute } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import type { ConversationId } from "@avazal/schema/chat/ids";
import type { Member, RunApprovals } from "@avazal/schema/principal";
import { Data, type Duration, type Effect, type Option } from "effect";
import type { ThreadReply } from "../ports/run-replies";
import type { GitHubNativeClaim } from "./native-github-claim";
import type { RunRow } from "./run-rows";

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
  | "executor"
  | "nativeInput"
  | "nativeResult"
  | "nativeProgress"
> &
  Partial<
    Pick<RunRow, "model" | "modelFallback" | "executor" | "nativeProgress">
  > & {
    readonly captain?: CaptainSnapshot | null;
    readonly nativeInput?: SlackNativeInput | null;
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
export class NativeRuleChanged extends Data.TaggedError("NativeRuleChanged") {}

export interface RunStoreShape {
  readonly admitVerifiedNative: (
    event: GitHubMerge,
    selection: GitHubNativeSelection
  ) => Effect.Effect<
    | { readonly _tag: "Admitted" | "Existing"; readonly runId: AgentRunId }
    | { readonly _tag: "Ineligible" }
  >;

  readonly append: (
    row: Pick<RunRow, "id" | "organizationId">,
    events: readonly Appended[],
    cursor?: Option.Option<string>
  ) => Effect.Effect<readonly Envelope[]>;
  readonly attach: (
    runId: string,
    external: { readonly id: string; readonly url: string | null }
  ) => Effect.Effect<void>;
  readonly claim: (
    owner: string,
    limit: number,
    lease: Duration.Duration,
    includeNative?: boolean,
    held?: readonly string[]
  ) => Effect.Effect<readonly RunRow[]>;
  readonly claimGithub: (
    owner: string,
    limit: number,
    lease: Duration.Duration
  ) => Effect.Effect<readonly GitHubNativeClaim[]>;
  readonly create: (run: NewRun) => Effect.Effect<Option.Option<RunRow>>;
  readonly createSlackWithin: (
    run: NewRun & {
      readonly executor: "native";
      readonly nativeInput: SlackNativeInput;
    },
    quota: RunQuota
  ) => Effect.Effect<
    Option.Option<RunRow>,
    DailyRunLimit | HourlyRunLimit | RunOverlap | NativeRuleChanged
  >;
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
  readonly nextClaimable: (
    held: readonly string[],
    includeNative?: boolean
  ) => Effect.Effect<Option.Option<Date>>;
  readonly recentPullRequests: (
    member: Member,
    runId: AgentRunId
  ) => Effect.Effect<readonly string[]>;
  readonly recordDeliveries: (
    runId: string,
    deliveries: readonly RouteDelivery[]
  ) => Effect.Effect<void>;
  readonly release: (
    runId: string,
    owner: string,
    watch: boolean
  ) => Effect.Effect<void>;
  readonly renew: (
    runId: string,
    owner: string,
    lease: Duration.Duration
  ) => Effect.Effect<boolean>;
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
