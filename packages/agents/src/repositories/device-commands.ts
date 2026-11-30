import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { agentDeviceCommand } from "@avazal/db/schema";
import type {
  DeviceCommand,
  DeviceCommandPayload,
} from "@avazal/schema/agents/devices/device-command";
import {
  type AgentRunId,
  DeviceCommandId,
} from "@avazal/schema/agents/runs/ids";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import { and, eq, isNull, lt, sql } from "drizzle-orm";
import {
  Array as Arr,
  Clock,
  Context,
  Effect,
  Layer,
  Option,
  Order,
} from "effect";
import { SealedDeviceCommands } from "./sealed-rows";

export const DEVICE_COMMANDS_CHANNEL = "agent_device_commands";

export interface DeviceTarget {
  readonly deviceId: string;
  readonly organizationId: string;
}

interface Expired {
  readonly organizationId: string;
  readonly runId: string;
}

export interface DeviceCommandsShape {
  readonly claim: (deviceId: string) => Effect.Effect<readonly DeviceCommand[]>;
  readonly enqueue: (
    device: DeviceTarget,
    runId: string | null,
    payload: DeviceCommandPayload
  ) => Effect.Effect<DeviceCommandId>;
  readonly expire: (before: Date) => Effect.Effect<readonly Expired[]>;
  readonly finish: (
    deviceId: string,
    commandId: DeviceCommandId
  ) => Effect.Effect<Option.Option<{ readonly runId: string | null }>>;
  readonly withdraw: (commandId: DeviceCommandId) => Effect.Effect<void>;
}

export class DeviceCommands extends Context.Tag(
  "@avazal/agents/DeviceCommands"
)<DeviceCommands, DeviceCommandsShape>() {}

const unclaimed = isNull(agentDeviceCommand.claimedAt);

const oldestFirst = Order.mapInput(
  Order.Date,
  (row: { readonly createdAt: Date }) => row.createdAt
);

export const DeviceCommandsLive = Layer.effect(
  DeviceCommands,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const now = Effect.map(Clock.currentTimeMillis, (ms) => new Date(ms));

    const enqueue = Effect.fn("DeviceCommands.enqueue")(function* (
      device: DeviceTarget,
      runId: string | null,
      payload: DeviceCommandPayload
    ) {
      const id = yield* makeBrandedId(DeviceCommandId, "adcmd");
      const [row] = yield* sealed.seal(SealedDeviceCommands, [
        {
          id,
          organizationId: device.organizationId,
          deviceId: device.deviceId,
          runId,
          kind: payload._tag,
          payload,
          createdAt: yield* now,
          claimedAt: null,
          doneAt: null,
        },
      ]);
      if (row === undefined) {
        return yield* Effect.die(new Error("sealing returned no row"));
      }
      yield* Effect.promise(() =>
        db.transaction(async (tx) => {
          await tx.insert(agentDeviceCommand).values(row);
          await tx.execute(
            sql`SELECT pg_notify(${DEVICE_COMMANDS_CHANNEL}, ${device.deviceId})`
          );
        })
      );
      return id;
    });

    const claim = Effect.fn("DeviceCommands.claim")(function* (
      deviceId: string
    ) {
      const at = yield* now;
      const rows = yield* Effect.promise(() =>
        db
          .update(agentDeviceCommand)
          .set({ claimedAt: at })
          .where(and(eq(agentDeviceCommand.deviceId, deviceId), unclaimed))
          .returning()
      );
      const opened = yield* sealed.open(SealedDeviceCommands, rows);
      return Arr.sort(opened, oldestFirst).map(
        (row): DeviceCommand => ({
          id: row.id as DeviceCommandId,
          runId: row.runId as AgentRunId | null,
          payload: row.payload,
        })
      );
    });

    return DeviceCommands.of({
      enqueue,
      claim,
      finish: (deviceId, commandId) =>
        Effect.flatMap(now, (at) =>
          Effect.promise(() =>
            db
              .update(agentDeviceCommand)
              .set({ doneAt: at })
              .where(
                and(
                  eq(agentDeviceCommand.deviceId, deviceId),
                  eq(agentDeviceCommand.id, commandId),
                  isNull(agentDeviceCommand.doneAt)
                )
              )
              .returning({ runId: agentDeviceCommand.runId })
          )
        ).pipe(Effect.map(Arr.head), Effect.withSpan("DeviceCommands.finish")),
      withdraw: (commandId) =>
        Effect.promise(() =>
          db
            .delete(agentDeviceCommand)
            .where(and(eq(agentDeviceCommand.id, commandId), unclaimed))
        ).pipe(Effect.asVoid, Effect.withSpan("DeviceCommands.withdraw")),
      expire: (before) =>
        Effect.promise(() =>
          db
            .delete(agentDeviceCommand)
            .where(and(unclaimed, lt(agentDeviceCommand.createdAt, before)))
            .returning({
              organizationId: agentDeviceCommand.organizationId,
              runId: agentDeviceCommand.runId,
            })
        ).pipe(
          Effect.map(
            Arr.filterMap(({ organizationId, runId }) =>
              Option.map(Option.fromNullable(runId), (id) => ({
                organizationId,
                runId: id,
              }))
            )
          ),
          Effect.withSpan("DeviceCommands.expire")
        ),
    });
  })
);
