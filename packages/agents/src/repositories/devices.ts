import { Database } from "@avazal/db/client";
import { agentDevice, user } from "@avazal/db/schema";
import type { AgentDeviceId } from "@avazal/schema/agents/device-id";
import { DeviceReport } from "@avazal/schema/agents/devices";
import { DeviceNotFound } from "@avazal/schema/agents/devices-api";
import type { Session } from "@avazal/schema/principal";
import { and, eq } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Schema } from "effect";
import { makeDeviceQueue } from "./device-queue";

const missing = () =>
  new DeviceNotFound({ message: "No computer with that id is yours." });

const make = Effect.gen(function* () {
  const db = yield* Database;
  const queue = yield* makeDeviceQueue;
  const now = Effect.map(Clock.currentTimeMillis, (ms) => new Date(ms));
  const list = (organizationId: string) =>
    Effect.promise(() =>
      db
        .select({ device: agentDevice, ownerName: user.name })
        .from(agentDevice)
        .innerJoin(user, eq(user.id, agentDevice.ownerUserId))
        .where(eq(agentDevice.organizationId, organizationId))
    ).pipe(
      Effect.flatMap((rows) =>
        Effect.forEach(rows, ({ device, ownerName }) =>
          Schema.decodeUnknown(DeviceReport)(device).pipe(
            Effect.orDie,
            Effect.map((report) => ({ ...device, ...report, ownerName }))
          )
        )
      )
    );
  const get = (organizationId: string, deviceId: string) =>
    list(organizationId).pipe(
      Effect.flatMap((rows) => {
        const device = rows.find(({ id }) => id === deviceId);
        return device === undefined
          ? Effect.fail(missing())
          : Effect.succeed(device);
      })
    );
  const owned = (owner: Session, deviceId: string) =>
    get(owner.organizationId, deviceId).pipe(
      Effect.filterOrFail(
        (device) => device.ownerUserId === owner.userId,
        missing
      )
    );
  return {
    ...queue,
    list: (organizationId: string) =>
      list(organizationId).pipe(Effect.withSpan("Devices.list")),
    get: (organizationId: string, deviceId: string) =>
      get(organizationId, deviceId).pipe(Effect.withSpan("Devices.get")),
    owned: (owner: Session, deviceId: string) =>
      owned(owner, deviceId).pipe(Effect.withSpan("Devices.owned")),
    report: (owner: Session, deviceId: AgentDeviceId, report: DeviceReport) =>
      Effect.gen(function* () {
        const at = yield* now;
        const values = { ...report, lastSeenAt: at, updatedAt: at };
        const rows = yield* Effect.promise(() =>
          db
            .insert(agentDevice)
            .values({
              ...values,
              id: deviceId,
              organizationId: owner.organizationId,
              ownerUserId: owner.userId,
              createdAt: at,
            })
            .onConflictDoUpdate({
              target: agentDevice.id,
              set: values,
              setWhere: and(
                eq(agentDevice.organizationId, owner.organizationId),
                eq(agentDevice.ownerUserId, owner.userId)
              ),
            })
            .returning({ id: agentDevice.id })
        );
        if (rows.length === 0) {
          return yield* missing();
        }
        return yield* owned(owner, deviceId);
      }).pipe(Effect.withSpan("Devices.report")),
    heartbeat: (owner: Session, deviceId: AgentDeviceId) =>
      Effect.gen(function* () {
        const device = yield* owned(owner, deviceId);
        const at = yield* now;
        yield* Effect.promise(() =>
          db
            .update(agentDevice)
            .set({ lastSeenAt: at })
            .where(eq(agentDevice.id, deviceId))
        );
        return device;
      }).pipe(Effect.withSpan("Devices.heartbeat")),
  };
});

export class Devices extends Context.Tag("@avazal/agents/Devices")<
  Devices,
  Effect.Effect.Success<typeof make>
>() {}
export const DevicesLive = Layer.effect(Devices, make);
