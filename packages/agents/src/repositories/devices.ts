import { Database } from "@avazal/db/client";
import { agentConnection, agentDevice, agentRun } from "@avazal/db/schema";
import {
  CliStatus,
  type Device,
  type DeviceRegistration,
} from "@avazal/schema/agents/devices/device";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { DeviceNotFound } from "@avazal/schema/agents/runs/errors";
import type { AgentDeviceId } from "@avazal/schema/agents/runs/ids";
import type { Member } from "@avazal/schema/principal";
import { and, asc, eq } from "drizzle-orm";
import {
  Array as Arr,
  Clock,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Schema,
} from "effect";

export type DeviceRow = typeof agentDevice.$inferSelect;

export const TOUCH_EVERY = Duration.minutes(1);
const ONLINE_WITHIN = Duration.sum(TOUCH_EVERY, Duration.seconds(30));

const decodeClis = Schema.decodeUnknownOption(Schema.Array(CliStatus));

export const clisOf = (row: Pick<DeviceRow, "clis">) =>
  Option.getOrElse(decodeClis(row.clis), (): readonly CliStatus[] => []);

export const isOnline = (row: Pick<DeviceRow, "lastSeenAt">, now: Date) =>
  now.getTime() - row.lastSeenAt.getTime() < Duration.toMillis(ONLINE_WITHIN);

const viewOf = (row: DeviceRow, now: Date): Device => ({
  id: row.id as AgentDeviceId,
  name: row.name,
  clis: clisOf(row),
  online: isOnline(row, now),
  lastSeenAt: row.lastSeenAt,
});

const notFound = () =>
  new DeviceNotFound({ message: "No Mac with that id is linked to you." });

export interface DevicesShape {
  readonly drives: (
    deviceId: AgentDeviceId,
    runId: string
  ) => Effect.Effect<boolean>;
  readonly list: (member: Member) => Effect.Effect<readonly Device[]>;
  readonly owned: (
    member: Member,
    id: AgentDeviceId
  ) => Effect.Effect<DeviceRow, DeviceNotFound>;
  readonly register: (
    member: Member,
    id: AgentDeviceId,
    registration: DeviceRegistration
  ) => Effect.Effect<Device, DeviceNotFound>;
  readonly touch: (id: AgentDeviceId) => Effect.Effect<void>;
}

export class Devices extends Context.Tag("@avazal/agents/Devices")<
  Devices,
  DevicesShape
>() {}

const ownedBy = (member: Member) =>
  and(
    eq(agentDevice.organizationId, member.organizationId),
    eq(agentDevice.ownerUserId, member.userId)
  );

export const DevicesLive = Layer.effect(
  Devices,
  Effect.gen(function* () {
    const db = yield* Database;
    const now = Effect.map(Clock.currentTimeMillis, (ms) => new Date(ms));

    const owned = (member: Member, id: AgentDeviceId) =>
      Effect.promise(() =>
        db
          .select()
          .from(agentDevice)
          .where(and(ownedBy(member), eq(agentDevice.id, id)))
      ).pipe(
        Effect.flatMap(Arr.head),
        Effect.orElseFail(notFound),
        Effect.withSpan("Devices.owned")
      );

    const syncConnections = (id: AgentDeviceId, clis: readonly CliStatus[]) =>
      Effect.forEach(
        clis,
        (status) =>
          Effect.promise(() =>
            db
              .update(agentConnection)
              .set({
                status: status.signedIn ? "ok" : "broken",
                targets: status.targets,
              })
              .where(
                and(
                  eq(agentConnection.deviceId, id),
                  eq(
                    agentConnection.provider,
                    HARNESS_INFO[status.cli].provider
                  )
                )
              )
          ),
        { discard: true }
      );

    const register = Effect.fn("Devices.register")(function* (
      member: Member,
      id: AgentDeviceId,
      registration: DeviceRegistration
    ) {
      const at = yield* now;
      const [row] = yield* Effect.promise(() =>
        db
          .insert(agentDevice)
          .values({
            id,
            organizationId: member.organizationId,
            ownerUserId: member.userId,
            name: registration.name,
            clis: registration.clis,
            lastSeenAt: at,
            createdAt: at,
          })
          .onConflictDoUpdate({
            target: agentDevice.id,
            set: {
              name: registration.name,
              clis: registration.clis,
              lastSeenAt: at,
            },
            setWhere: ownedBy(member),
          })
          .returning()
      );
      if (row === undefined) {
        return yield* notFound();
      }
      yield* syncConnections(id, registration.clis);
      return viewOf(row, at);
    });

    return Devices.of({
      list: (member) =>
        Effect.zipWith(
          Effect.promise(() =>
            db
              .select()
              .from(agentDevice)
              .where(ownedBy(member))
              .orderBy(asc(agentDevice.createdAt))
          ),
          now,
          (rows, at) => rows.map((row) => viewOf(row, at))
        ).pipe(Effect.withSpan("Devices.list")),
      owned,
      drives: (deviceId, runId) =>
        Effect.promise(() =>
          db
            .select({ id: agentRun.id })
            .from(agentRun)
            .innerJoin(
              agentConnection,
              eq(agentRun.connectionId, agentConnection.id)
            )
            .where(
              and(
                eq(agentRun.id, runId),
                eq(agentConnection.deviceId, deviceId)
              )
            )
        ).pipe(
          Effect.map(Arr.isNonEmptyReadonlyArray),
          Effect.withSpan("Devices.drives")
        ),
      register: (member, id, registration) =>
        register(member, id, registration).pipe(
          Effect.annotateLogs({ deviceId: id })
        ),
      touch: (id) =>
        Effect.flatMap(now, (at) =>
          Effect.promise(() =>
            db
              .update(agentDevice)
              .set({ lastSeenAt: at })
              .where(eq(agentDevice.id, id))
          )
        ).pipe(Effect.asVoid, Effect.withSpan("Devices.touch")),
    });
  })
);
