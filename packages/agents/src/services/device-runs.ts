import { Listener } from "@avazal/db-client/listener";
import type {
  DeviceCommand,
  DeviceCommandResult,
} from "@avazal/schema/agents/devices/device-command";
import {
  type DeviceNotFound,
  RunNotFound,
} from "@avazal/schema/agents/runs/errors";
import type { RunEvent } from "@avazal/schema/agents/runs/events";
import type {
  AgentDeviceId,
  DeviceCommandId,
} from "@avazal/schema/agents/runs/ids";
import type { Member } from "@avazal/schema/principal";
import { RunReplies } from "@avazal/triggers/runs/run-replies";
import {
  Clock,
  Context,
  Duration,
  Effect,
  Layer,
  Match,
  Option,
  PubSub,
  Runtime,
  Schedule,
  Stream,
} from "effect";
import {
  DEVICE_COMMANDS_CHANNEL,
  DeviceCommands,
} from "../repositories/device-commands";
import { Devices, TOUCH_EVERY } from "../repositories/devices";
import type { RunRow } from "../repositories/run-rows";
import { RunStore } from "../repositories/run-store";

const CLAIM_FALLBACK = Duration.seconds(30);
const NUDGES = 256;
const QUEUED_FOR = Duration.hours(24);
const EXPIRE_EVERY = Duration.minutes(10);
const OFFLINE = "Your Mac didn't come online.";

export interface DeviceRunsShape {
  readonly commands: (
    member: Member,
    deviceId: AgentDeviceId
  ) => Effect.Effect<Stream.Stream<DeviceCommand>, DeviceNotFound>;
  readonly done: (
    member: Member,
    deviceId: AgentDeviceId,
    commandId: DeviceCommandId,
    result: DeviceCommandResult
  ) => Effect.Effect<void, DeviceNotFound>;
  readonly expire: Effect.Effect<void>;
  readonly report: (
    member: Member,
    deviceId: AgentDeviceId,
    runId: string,
    events: readonly RunEvent[]
  ) => Effect.Effect<void, DeviceNotFound | RunNotFound>;
}

export class DeviceRuns extends Context.Tag("@avazal/agents/DeviceRuns")<
  DeviceRuns,
  DeviceRunsShape
>() {}

const runNotFound = () =>
  new RunNotFound({ message: "No run on this Mac has that id." });

const wakes = (nudge: Option.Option<string>, deviceId: AgentDeviceId) =>
  Option.isNone(nudge) || nudge.value === deviceId;

export const DeviceRunsLive = Layer.scoped(
  DeviceRuns,
  Effect.gen(function* () {
    const devices = yield* Devices;
    const commands = yield* DeviceCommands;
    const store = yield* RunStore;
    const replies = yield* RunReplies;
    const listener = yield* Listener;
    const nudges = yield* PubSub.sliding<Option.Option<string>>(NUDGES);
    const runtime = yield* Effect.runtime<never>();

    yield* listener.listen({
      channels: [DEVICE_COMMANDS_CHANNEL],
      onNotification: (_channel, deviceId) =>
        Runtime.runFork(runtime)(
          PubSub.publish(nudges, Option.fromNullable(deviceId))
        ),
      onReconnect: PubSub.publish(nudges, Option.none()),
    });

    const settle = (row: RunRow, event: RunEvent, key: string) =>
      Effect.zipRight(
        store.append(row, [{ event, key }]),
        replies.refresh(row.id)
      );

    const fail = (row: RunRow, detail: string, key: string) =>
      Effect.zipRight(
        settle(row, { _tag: "StateChanged", state: "failed", detail }, key),
        store.stop(row.id)
      );

    const apply = (
      row: RunRow,
      commandId: DeviceCommandId,
      result: DeviceCommandResult
    ) =>
      Match.valueTags(result, {
        Started: ({ sessionId, url }) =>
          Effect.zipRight(
            store.attach(row.id, { id: sessionId, url }),
            settle(row, { _tag: "StateChanged", state: "working" }, "started")
          ),
        Failed: ({ message }) => fail(row, message, `failed:${commandId}`),
        Sent: () => Effect.void,
      });

    const done = Effect.fn("DeviceRuns.done")(function* (
      member: Member,
      deviceId: AgentDeviceId,
      commandId: DeviceCommandId,
      result: DeviceCommandResult
    ) {
      yield* devices.owned(member, deviceId);
      const finished = yield* commands.finish(deviceId, commandId);
      const runId = Option.flatMapNullable(finished, ({ runId }) => runId);
      if (Option.isNone(runId)) {
        if (result._tag === "Failed") {
          yield* Effect.logWarning("device command failed").pipe(
            Effect.annotateLogs({ commandId, reason: result.message })
          );
        }
        return;
      }
      const row = yield* store.row(runId.value);
      if (Option.isSome(row)) {
        yield* apply(row.value, commandId, result);
      }
    });

    const report = Effect.fn("DeviceRuns.report")(function* (
      member: Member,
      deviceId: AgentDeviceId,
      runId: string,
      events: readonly RunEvent[]
    ) {
      yield* devices.owned(member, deviceId);
      if (!(yield* devices.drives(deviceId, runId))) {
        return yield* runNotFound();
      }
      const row = yield* Effect.flatMap(store.row(runId), (found) =>
        Effect.orElseFail(found, runNotFound)
      );
      yield* store.append(
        row,
        events.map((event) => ({ event, key: null }))
      );
      yield* replies.refresh(row.id);
    });

    const claims = (deviceId: AgentDeviceId) =>
      Stream.unwrapScoped(
        Effect.map(PubSub.subscribe(nudges), (woken) =>
          Stream.merge(
            Stream.fromQueue(woken).pipe(
              Stream.filter((nudge) => wakes(nudge, deviceId))
            ),
            Stream.tick(CLAIM_FALLBACK)
          ).pipe(
            Stream.mapEffect(() => commands.claim(deviceId)),
            Stream.flattenIterables
          )
        )
      );

    const commandsOf = (member: Member, deviceId: AgentDeviceId) =>
      Effect.as(
        devices.owned(member, deviceId),
        Stream.merge(
          claims(deviceId),
          Stream.drain(
            Stream.repeatEffectWithSchedule(
              devices.touch(deviceId),
              Schedule.spaced(TOUCH_EVERY)
            )
          )
        )
      ).pipe(Effect.withSpan("DeviceRuns.commands"));

    const expire = Effect.gen(function* () {
      const at = yield* Clock.currentTimeMillis;
      const expired = yield* commands.expire(
        new Date(at - Duration.toMillis(QUEUED_FOR))
      );
      yield* Effect.forEach(
        expired,
        ({ runId }) =>
          Effect.flatMap(
            store.row(runId),
            Option.match({
              onNone: () => Effect.void,
              onSome: (row) => fail(row, OFFLINE, "device-offline"),
            })
          ),
        { discard: true }
      );
    }).pipe(Effect.withSpan("DeviceRuns.expire"));

    return DeviceRuns.of({
      commands: commandsOf,
      done: (member, deviceId, commandId, result) =>
        done(member, deviceId, commandId, result).pipe(
          Effect.annotateLogs({ deviceId, commandId })
        ),
      report: (member, deviceId, runId, events) =>
        report(member, deviceId, runId, events).pipe(
          Effect.annotateLogs({ deviceId, runId })
        ),
      expire,
    });
  })
);

export const DeviceExpiryLive = Layer.scopedDiscard(
  Effect.flatMap(DeviceRuns, ({ expire }) =>
    Effect.forkScoped(
      expire.pipe(
        Effect.catchAllCause((cause) =>
          Effect.logWarning("device command expiry failed", cause)
        ),
        Effect.repeat(Schedule.spaced(EXPIRE_EVERY))
      )
    )
  )
);
