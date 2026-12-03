import { NativeRun } from "@avazal/agents/ports/native-run";
import { type RunRow, stateOf } from "@avazal/agents/repositories/run-rows";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { isFinal } from "@avazal/schema/agents/runs/events";
import {
  NativeProgress,
  type SlackBlock,
  type SlackNativeInput,
} from "@avazal/schema/ambient/triggers/native-slack";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import type { Member } from "@avazal/schema/principal";
import { Clock, Effect, Layer, Option, Schema } from "effect";
import { SlackNative } from "../../ports/slack-native";
import { makeNativeProgress } from "../../repositories/native-run-progress";
import { TriggerStore } from "../../repositories/trigger-store";
import { makeDecide } from "./native-decide";
import { makeSend } from "./native-delivery";

interface Job {
  readonly input: SlackNativeInput;
  readonly leaseOwner: string;
  readonly progress: NativeProgress;
  readonly row: RunRow;
}

const decodeProgress = Schema.decodeUnknownOption(NativeProgress);

export const NativeSlackRunnerLive = Layer.effect(
  NativeRun,
  Effect.gen(function* () {
    const rules = yield* TriggerStore;
    const runs = yield* RunStore;
    const slack = yield* SlackNative;
    const persist = yield* makeNativeProgress;
    const decide = yield* makeDecide;
    const send = yield* makeSend;

    const currentOwner = Effect.fn("NativeSlack.currentOwner")(function* (
      row: RunRow,
      input: SlackNativeInput
    ) {
      if (row.triggerId === null) {
        return Option.none();
      }
      const stored = yield* rules.load(row.triggerId as TriggerId);
      return Option.flatMap(stored, (rule) =>
        rule.organizationId === row.organizationId &&
        rule.revision === input.ruleRevision &&
        rule.trigger.enabled &&
        rule.trigger.paused === null &&
        rule.trigger.agent?._tag === "Avazal" &&
        rule.trigger.scope === "personal" &&
        rule.trigger.ownerId === row.requesterUserId
          ? rule.owner
          : Option.none()
      );
    });

    const finish = (row: RunRow, failed: boolean) =>
      runs
        .append(row, [
          {
            event: { _tag: "StateChanged", state: failed ? "failed" : "done" },
            key: "native:settled",
          },
        ])
        .pipe(Effect.as("done" as const));

    const updates = ({ row, leaseOwner, progress }: Job) => {
      const save = (next: NativeProgress) =>
        persist(row, leaseOwner, next).pipe(Effect.as("continue" as const));
      const block = (reason: SlackBlock) =>
        save({
          ...progress,
          execution:
            progress.execution._tag === "Queued"
              ? { _tag: "ExecutionBlocked", reason }
              : progress.execution,
          delivery: { _tag: "Blocked", reason },
        });
      return { save, block };
    };

    const execute = Effect.fn("NativeSlack.execute")(function* (
      job: Job,
      owner: Member
    ) {
      const {
        row,
        leaseOwner,
        input,
        progress: { attempts },
      } = job;
      const { save } = updates(job);
      const decision = yield* decide(owner, input);
      if (decision._tag !== "SlackResult") {
        return yield* save({
          execution: decision,
          attempts,
          delivery:
            decision._tag === "NoAction"
              ? { _tag: "Skipped", reason: "no_action" }
              : { _tag: "Blocked", reason: decision.reason },
        });
      }
      yield* persist(
        row,
        leaseOwner,
        {
          execution: { _tag: "ReadyToSend", resultRef: row.id },
          attempts,
          delivery:
            input.event._tag === "Preview"
              ? { _tag: "Skipped", reason: "preview" }
              : { _tag: "Pending" },
        },
        { result: decision, requireRevision: input.ruleRevision }
      );
      return "continue";
    });

    const deliver = Effect.fn("NativeSlack.deliver")(function* (
      job: Job,
      owner: Member
    ) {
      const {
        row,
        input,
        leaseOwner,
        progress: { execution, attempts },
      } = job;
      const { save, block } = updates(job);
      const { nativeResult: result } = row;
      if (
        execution._tag !== "ReadyToSend" ||
        result === null ||
        input.event._tag === "Preview"
      ) {
        return yield* finish(row, true);
      }

      const destination = yield* slack
        .destination(owner, input.destination)
        .pipe(
          Effect.timeoutOption("5 seconds"),
          Effect.map(Option.getOrElse(() => "changed" as const))
        );
      if (destination === "changed") {
        return yield* block("destination_changed");
      }
      if (destination === "dm_off") {
        return yield* save({
          execution,
          attempts,
          delivery: { _tag: "Skipped", reason: "dm_off" },
        });
      }
      const incremented = attempts + 1;
      const reserved = yield* persist(
        row,
        leaseOwner,
        {
          execution,
          attempts: incremented,
          delivery: { _tag: "Sending" },
        },
        { requireRevision: input.ruleRevision }
      );
      if (!reserved) {
        return "continue";
      }
      const sent = yield* send(
        row,
        owner,
        input.destination,
        result.text,
        incremented
      );
      const persisted = yield* persist(row, leaseOwner, {
        execution,
        attempts: incremented,
        delivery: sent,
      });
      return persisted && sent._tag === "RetryableFailure"
        ? "wait"
        : "continue";
    });

    const missingModel = ({ row, input, progress }: Job) =>
      progress.execution._tag === "Queued" &&
      input.recipe === "summarize" &&
      !slack.modelAvailable(row.organizationId);

    const runAuthorized = Effect.fn("NativeSlack.runAuthorized")(function* (
      job: Job,
      owner: Member
    ) {
      const { block } = updates(job);
      if (missingModel(job)) {
        return yield* block("model_unavailable");
      }
      const canRead = yield* slack
        .canRead(owner, job.input)
        .pipe(
          Effect.timeoutOption("5 seconds"),
          Effect.map(Option.getOrElse(() => false))
        );
      if (!canRead) {
        return yield* block("access_revoked");
      }
      return job.progress.execution._tag === "Queued"
        ? yield* execute(job, owner)
        : yield* deliver(job, owner);
    });

    const step = Effect.fn("NativeSlack.step")(function* (
      row: RunRow,
      leaseOwner: string
    ): Effect.fn.Return<"continue" | "done" | "wait"> {
      const { nativeInput: input } = row;
      const progress = decodeProgress(row.nativeProgress);
      if (isFinal(stateOf(row))) {
        return "done";
      }
      if (input !== null && "_tag" in input) {
        return "wait";
      }
      if (input === null || Option.isNone(progress)) {
        return yield* finish(row, true);
      }
      const job = { row, input, leaseOwner, progress: progress.value };
      if (job.progress.execution._tag === "Queued") {
        const now = yield* Clock.currentTimeMillis;
        yield* Effect.annotateCurrentSpan(
          "run.queued_age_ms",
          Math.max(0, now - row.createdAt.getTime())
        );
      }
      const { delivery } = job.progress;
      const { save, block } = updates(job);
      if (delivery._tag === "Sending") {
        return yield* save({
          ...job.progress,
          delivery: { _tag: "Uncertain", reason: "send_unconfirmed" },
        });
      }
      if (delivery._tag !== "Pending" && delivery._tag !== "RetryableFailure") {
        return yield* finish(
          row,
          delivery._tag !== "Delivered" && delivery._tag !== "Skipped"
        );
      }
      if (slack.enabledFor?.(row.organizationId) === false) {
        return yield* block("feature_off");
      }
      const owner = yield* currentOwner(row, input);
      if (Option.isNone(owner)) {
        return yield* block("rule_changed");
      }
      return yield* runAuthorized(job, owner.value);
    });

    return NativeRun.of({ step });
  })
);
