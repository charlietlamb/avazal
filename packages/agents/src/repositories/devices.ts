import { Database } from "@avazal/db/client";
import { agentDevice, agentRun, agentRunEvent, user } from "@avazal/db/schema";
import type { AgentDeviceId } from "@avazal/schema/agents/device-id";
import { DeviceReport } from "@avazal/schema/agents/devices";
import { DeviceNotFound } from "@avazal/schema/agents/devices-api";
import type { Session } from "@avazal/schema/principal";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Option, Schema } from "effect";

const missing = () =>
  new DeviceNotFound({ message: "No computer with that id is yours." });

const make = Effect.gen(function* () {
  const db = yield* Database;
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
    claim: (deviceId: string, organizationId: string) =>
      Effect.gen(function* () {
        const queued = and(
          eq(agentRun.organizationId, organizationId),
          eq(agentRun.deviceId, deviceId),
          eq(agentRun.state, "queued"),
          isNull(agentRun.externalId)
        );
        const candidate = db
          .select({ id: agentRun.id })
          .from(agentRun)
          .where(
            and(
              queued,
              sql`exists (select 1 from ${agentRunEvent} where ${agentRunEvent.runId} = ${agentRun.id} and ${agentRunEvent.key} = 'prompt')`
            )
          )
          .orderBy(asc(agentRun.createdAt), asc(agentRun.id))
          .limit(1)
          .for("update", { skipLocked: true });
        const rows = yield* Effect.promise(() =>
          db
            .update(agentRun)
            .set({ externalId: sql`${agentRun.id}` })
            .where(and(queued, inArray(agentRun.id, candidate)))
            .returning({ id: agentRun.id })
        );
        return Option.fromNullable(rows[0]?.id);
      }).pipe(Effect.withSpan("Devices.claim")),
  };
});

export class Devices extends Context.Tag("@avazal/agents/Devices")<
  Devices,
  Effect.Effect.Success<typeof make>
>() {}
export const DevicesLive = Layer.effect(Devices, make);
