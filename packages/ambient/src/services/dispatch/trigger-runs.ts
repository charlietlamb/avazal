import { Connections } from "@avazal/agents/repositories/connections";
import type {
  DailyRunLimit,
  HourlyRunLimit,
  NativeRuleChanged,
} from "@avazal/agents/repositories/run-store-shape";
import { RunControl } from "@avazal/agents/services/run-control";
import { Billing } from "@avazal/billing/ports/billing";
import { ChatReads } from "@avazal/chat/repositories/chat-reads";
import type {
  AgentRejected,
  ConnectionNotFound,
  RunFinished,
  RunNotFound,
} from "@avazal/schema/agents/runs/errors";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type {
  RunDraft,
  RunView,
  TriggerCause,
} from "@avazal/schema/agents/runs/run";
import type { RunOverlap } from "@avazal/schema/ambient/triggers/errors";
import type {
  AdmitRefusal,
  Fired,
  FiredAt,
} from "@avazal/schema/ambient/triggers/fired";
import type { SlackNativeInput } from "@avazal/schema/ambient/triggers/native-slack";
import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import type { Member } from "@avazal/schema/principal";
import {
  Clock,
  Config,
  Context,
  Duration,
  Effect,
  Either,
  Layer,
  Option,
} from "effect";
import {
  type AdmitContext,
  type Admitted,
  admit,
  type MatchedThread,
  offRefusal,
} from "../../domain/triggers/admit";
import { dayWindow } from "../../domain/triggers/day-window";
import {
  draftedRoutes,
  hasPost,
  placesNamed,
  runApprovalsOf,
  type ThreadFire,
} from "../../domain/triggers/routes";
import {
  TriggerRosters,
  TriggerRostersLive,
} from "../../repositories/trigger-rosters";
import type { StoredTrigger } from "../../repositories/trigger-store";
import { makeNativeLaunch } from "../native/native-launch";
import type { Matched } from "../trigger-matches";
import { followUpText } from "./trigger-packet";
import { TriggerPauses } from "./trigger-pauses";

const TriggerHourlyRuns = Config.integer("TRIGGER_HOURLY_RUNS").pipe(
  Config.withDefault(6)
);

const TriggerDailyRuns = Config.integer("TRIGGER_DAILY_RUNS").pipe(
  Config.withDefault(20)
);

interface Start {
  readonly cause: TriggerCause;
  readonly fire: ThreadFire;
  readonly overlap: boolean;
  readonly runId: AgentRunId;
  readonly score?: FiredAt;
  readonly thread?: string;
}

export type ConnectedTriggerStart = Start & { readonly draft: RunDraft };
export type TriggerStart =
  | ConnectedTriggerStart
  | (Start & { readonly nativeInput: SlackNativeInput });

export type LaunchError =
  | AgentRejected
  | ConnectionNotFound
  | DailyRunLimit
  | HourlyRunLimit
  | NativeRuleChanged
  | RunOverlap;

export interface TriggerRunsShape {
  readonly admit: (
    stored: StoredTrigger,
    fired: Fired
  ) => Effect.Effect<Either.Either<Admitted, AdmitRefusal>>;
  readonly forward: (
    member: Member,
    runId: AgentRunId,
    thread: MatchedThread
  ) => Effect.Effect<void, RunNotFound | RunFinished | AgentRejected>;
  readonly launch: (
    trigger: Trigger,
    member: Member,
    timeZone: string | null,
    start: TriggerStart
  ) => Effect.Effect<RunView, LaunchError>;
}

export class TriggerRuns extends Context.Tag("@avazal/ambient/TriggerRuns")<
  TriggerRuns,
  TriggerRunsShape
>() {}

export const TriggerRunsLive = Layer.effect(
  TriggerRuns,
  Effect.gen(function* () {
    const keys = yield* Connections;
    const { launchNative, nativeEnabled } = yield* makeNativeLaunch;
    const reads = yield* ChatReads;
    const control = yield* RunControl;
    const billing = yield* Billing;
    const pauses = yield* TriggerPauses;
    const rosters = yield* TriggerRosters;
    const dailyRuns = yield* TriggerDailyRuns;
    const hourlyRuns = yield* TriggerHourlyRuns;

    const threadOf = (member: Member, fired: Matched) =>
      reads
        .replies(
          member,
          fired.conversationId,
          fired.threadId ?? fired.messageId
        )
        .pipe(
          Effect.map(
            Option.flatMap((page) =>
              Option.fromNullable(
                [page.root, ...page.replies].find(
                  ({ id }) => id === fired.messageId
                )
              ).pipe(Option.map((message) => ({ message, page })))
            )
          )
        );

    const contextOf = (
      { owner, enabledAt, trigger }: StoredTrigger,
      fired: Fired
    ): Effect.Effect<AdmitContext> =>
      Option.match(owner, {
        onNone: () =>
          Effect.succeed({
            owner,
            enabledAt,
            entitled: false,
            keys: [],
            thread: Option.none(),
          }),
        onSome: (member) =>
          Effect.all(
            {
              entitled: billing.entitled(
                { id: member.organizationId, entityId: member.userId },
                "triggers"
              ),
              keys:
                trigger.agent?._tag === "Avazal"
                  ? Effect.succeed([])
                  : keys.list(member),
              thread:
                fired._tag === "Matched"
                  ? threadOf(member, fired)
                  : Effect.succeedNone,
            },
            { concurrency: "unbounded" }
          ).pipe(
            Effect.map((parts) => ({
              ...parts,
              owner,
              enabledAt,
              nativeEnabled: nativeEnabled(member.organizationId),
            }))
          ),
      });

    const admitted = (
      stored: StoredTrigger,
      fired: Fired
    ): Effect.Effect<Either.Either<Admitted, AdmitRefusal>> =>
      Option.match(offRefusal(stored.trigger), {
        onSome: (off) => Effect.succeed(Either.left(off)),
        onNone: () =>
          stored.trigger.agent?._tag === "Avazal" &&
          stored.trigger.agent.slack !== undefined &&
          !nativeEnabled(stored.organizationId)
            ? Effect.succeed(Either.left({ _tag: "FeatureOff" }))
            : Effect.map(contextOf(stored, fired), (context) =>
                admit(stored.trigger, fired, context)
              ).pipe(
                Effect.tap((decision) =>
                  Either.isLeft(decision) &&
                  decision.left._tag === "KeyBroken" &&
                  Option.isSome(stored.owner)
                    ? pauses.pause(
                        stored.owner.value,
                        stored.trigger,
                        "key_broken",
                        null
                      )
                    : Effect.void
                )
              ),
      });

    const launch = (
      original: Trigger,
      member: Member,
      timeZone: string | null,
      start: TriggerStart
    ) =>
      Effect.gen(function* () {
        const { cause, fire, score, runId, overlap, thread } = start;
        const at = yield* Clock.currentTimeMillis;
        const day = dayWindow(new Date(at), timeZone);
        const drafted =
          score?.sensitivity === "relaxed" && hasPost(original.routes);
        const trigger = drafted
          ? { ...original, routes: draftedRoutes(original.routes) }
          : original;
        const quota = {
          cause,
          ...(cause === "message"
            ? {
                hourly: {
                  limit: hourlyRuns,
                  since: new Date(at - Duration.toMillis(Duration.hours(1))),
                },
              }
            : {}),
          limit: dailyRuns,
          ...(score === undefined ? {} : { match: { ...score, drafted } }),
          overlap,
          ...(thread === undefined ? {} : { thread }),
          since: day.since,
          triggerId: trigger.id,
        };
        const keyBroken = pauses.pause(member, trigger, "key_broken", null);
        const begin: Effect.Effect<RunView, LaunchError> =
          "nativeInput" in start
            ? launchNative(trigger, member, runId, start.nativeInput, quota)
            : Effect.gen(function* () {
                const known = yield* rosters.load(
                  member.organizationId,
                  placesNamed(trigger, fire)
                );
                return yield* control.startForTrigger(member, start.draft, {
                  approvals: runApprovalsOf(trigger, fire, known),
                  runId,
                  quota,
                });
              });
        return yield* begin.pipe(
          Effect.tap((run) =>
            Effect.logInfo("trigger run started").pipe(
              Effect.annotateLogs({ runId: run.id })
            )
          ),
          Effect.tapErrorTag("DailyRunLimit", () =>
            pauses.pause(member, trigger, "daily_limit", day.until)
          ),
          Effect.tapErrorTag("ConnectionNotFound", () => keyBroken),
          Effect.tapErrorTag("AgentRejected", (error) =>
            error.reason === "unauthorized" ? keyBroken : Effect.void
          )
        );
      });

    const forward = Effect.fn("TriggerRuns.forward")(
      (member: Member, runId: AgentRunId, { page, message }: MatchedThread) =>
        control.send(
          member,
          runId,
          { text: followUpText(page, message), delivery: "queue" },
          `${message.conversationId}:${message.id}`
        )
    );

    return TriggerRuns.of({ admit: admitted, forward, launch });
  })
).pipe(Layer.provide(TriggerRostersLive));
