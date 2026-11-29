import { HarnessKeys } from "@avazal/agents/repositories/harness-keys";
import { RunControl } from "@avazal/agents/services/run-control";
import { triggerRunId } from "@avazal/agents/services/run-ids";
import { Billing } from "@avazal/billing/ports/billing";
import { ChatReads } from "@avazal/chat/repositories/chat-reads";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { RunDraft } from "@avazal/schema/agents/runs/run";
import type {
  AdmitRefusal,
  Fired,
} from "@avazal/schema/ambient/triggers/fired";
import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import type { Member } from "@avazal/schema/principal";
import { Clock, Config, Context, Effect, Either, Layer, Option } from "effect";
import {
  type AdmitContext,
  type Admitted,
  admit,
} from "../../domain/triggers/admit";
import { dayWindow } from "../../domain/triggers/day-window";
import { ReceiptStoreLive } from "../../repositories/receipt-store";
import {
  type StoredTrigger,
  TriggerStore,
} from "../../repositories/trigger-store";
import { type Matched, TriggerMatches } from "../trigger-matches";
import { triggerDraft } from "./trigger-packet";
import {
  PauseNoticesLive,
  TriggerPauses,
  TriggerPausesLive,
} from "./trigger-pauses";

const TriggerDailyRuns = Config.integer("TRIGGER_DAILY_RUNS").pipe(
  Config.withDefault(20)
);

export interface TriggerDispatchShape {
  readonly fire: (triggerId: TriggerId, fired: Fired) => Effect.Effect<void>;
}

export class TriggerDispatch extends Context.Tag(
  "@avazal/ambient/TriggerDispatch"
)<TriggerDispatch, TriggerDispatchShape>() {}

interface Start {
  readonly draft: RunDraft;
  readonly runId: AgentRunId;
}

const refused = (refusal: AdmitRefusal) =>
  Effect.logInfo("trigger fire refused").pipe(
    Effect.annotateLogs({ reason: refusal._tag })
  );

export const TriggerDispatchLive = Layer.effect(
  TriggerDispatch,
  Effect.gen(function* () {
    const store = yield* TriggerStore;
    const keys = yield* HarnessKeys;
    const reads = yield* ChatReads;
    const control = yield* RunControl;
    const billing = yield* Billing;
    const pauses = yield* TriggerPauses;
    const dailyRuns = yield* TriggerDailyRuns;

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
      { owner, enabledAt }: StoredTrigger,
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
                { id: member.organizationId },
                "triggers"
              ),
              keys: keys.list(member),
              thread:
                fired._tag === "Matched"
                  ? threadOf(member, fired)
                  : Effect.succeedNone,
            },
            { concurrency: "unbounded" }
          ).pipe(Effect.map((parts) => ({ ...parts, owner, enabledAt }))),
      });

    const start = (
      trigger: Trigger,
      member: Member,
      timeZone: string | null,
      { draft, runId }: Start
    ) =>
      Effect.gen(function* () {
        const day = dayWindow(
          new Date(yield* Clock.currentTimeMillis),
          timeZone
        );
        const pause = pauses.pause(member, trigger, "key_broken", null);
        yield* control
          .startForTrigger(member, draft, {
            runId,
            quota: {
              limit: dailyRuns,
              since: day.since,
              triggerId: trigger.id,
            },
          })
          .pipe(
            Effect.tap((run) =>
              Effect.logInfo("trigger run started").pipe(
                Effect.annotateLogs({ runId: run.id })
              )
            ),
            Effect.asVoid,
            Effect.catchTags({
              DailyRunLimit: () =>
                pauses.pause(member, trigger, "daily_limit", day.until),
              CredentialNotFound: () => pause,
              AgentRejected: (error) =>
                error.reason === "unauthorized"
                  ? pause
                  : Effect.logWarning("trigger run was rejected").pipe(
                      Effect.annotateLogs({ reason: error.reason })
                    ),
            })
          );
      });

    const startOf = (
      trigger: Trigger,
      fired: Fired,
      { agent, member, thread }: Admitted
    ): Option.Option<Start> =>
      fired._tag === "Due"
        ? Option.none()
        : Option.map(thread, ({ page, message }) => ({
            draft: triggerDraft(trigger, agent, page, message),
            runId: triggerRunId(
              member.organizationId,
              trigger.id,
              fired.conversationId,
              message.thread?.rootId ?? message.id
            ),
          }));

    const fire = Effect.fn("TriggerDispatch.fire")(function* (
      triggerId: TriggerId,
      fired: Fired
    ) {
      const found = yield* store.load(triggerId);
      if (Option.isNone(found)) {
        return yield* refused({ _tag: "Gone" });
      }
      const stored = found.value;
      const { trigger } = stored;
      const decision = admit(trigger, fired, yield* contextOf(stored, fired));
      if (Either.isLeft(decision)) {
        const refusal = decision.left;
        return refusal._tag === "KeyBroken" && Option.isSome(stored.owner)
          ? yield* pauses.pause(stored.owner.value, trigger, "key_broken", null)
          : yield* refused(refusal);
      }
      const admitted = decision.right;
      const run = startOf(trigger, fired, admitted);
      if (Option.isNone(run)) {
        return yield* Effect.logWarning("trigger slot has no run yet");
      }
      yield* start(trigger, admitted.member, stored.ownerTimeZone, run.value);
    });

    return TriggerDispatch.of({
      fire: (triggerId, fired) =>
        fire(triggerId, fired).pipe(
          Effect.annotateLogs({
            triggerId,
            ...(fired._tag === "Matched"
              ? {
                  conversationId: fired.conversationId,
                  messageId: fired.messageId,
                }
              : { slot: fired.slot.toISOString() }),
          })
        ),
    });
  })
).pipe(Layer.provide(TriggerPausesLive));

export const TriggerMatchesDispatch = Layer.effect(
  TriggerMatches,
  Effect.map(TriggerDispatch, (dispatch) =>
    TriggerMatches.of({
      onMatch: ({ trigger, ...matched }) =>
        dispatch.fire(trigger.id, { _tag: "Matched", ...matched }),
    })
  )
).pipe(Layer.provide(TriggerDispatchLive));

export const TriggerMatchesLive = TriggerMatchesDispatch.pipe(
  Layer.provide(PauseNoticesLive.pipe(Layer.provide(ReceiptStoreLive)))
);
