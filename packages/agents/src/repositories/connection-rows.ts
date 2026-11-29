import type { agentConnection } from "@avazal/db/schema";
import {
  type Access,
  DeviceCli,
  Provider,
} from "@avazal/schema/agents/connections/access";
import type { Connection } from "@avazal/schema/agents/connections/connection";
import { harnessOfProvider } from "@avazal/schema/agents/connections/providers";
import { Target } from "@avazal/schema/agents/runs/harness";
import type {
  AgentConnectionId,
  AgentDeviceId,
} from "@avazal/schema/agents/runs/ids";
import { Match, Option, Schema } from "effect";
import { clisOf, type DeviceRow } from "./devices";

export type ConnectionRow = Omit<typeof agentConnection.$inferSelect, "secret">;

export interface DeviceSeen {
  readonly online: boolean;
  readonly row: DeviceRow;
}

const decodeTargets = Schema.decodeUnknownOption(Schema.Array(Target));
const decodeProvider = Schema.decodeUnknownSync(Provider);
const decodeCli = Schema.decodeUnknownSync(DeviceCli);

const HINT_LENGTH = 4;

export const keyHint = (key: string) => `••••${key.slice(-HINT_LENGTH)}`;

const deviceAccess = (provider: Provider, device: DeviceSeen): Access => {
  const cli = decodeCli(harnessOfProvider(provider));
  const status = clisOf(device.row).find((found) => found.cli === cli);
  return {
    _tag: "Device",
    deviceId: device.row.id as AgentDeviceId,
    deviceName: device.row.name,
    cli,
    version: status?.version ?? null,
    plan: status?.plan ?? null,
    online: device.online,
    lastSeenAt: device.row.lastSeenAt,
  };
};

const accessOf = (
  row: ConnectionRow,
  provider: Provider,
  device: DeviceSeen | null
): Access =>
  device === null
    ? Match.value(row.accessKind).pipe(
        Match.withReturnType<Access>(),
        Match.when("oauth", () => ({
          _tag: "OAuth",
          scopes: row.scopes ?? [],
          expiresAt: row.expiresAt ?? row.updatedAt,
        })),
        Match.when("routine", () => ({
          _tag: "Routine",
          routineId: row.principal,
        })),
        Match.orElse(() => ({ _tag: "Key", hint: row.hint }))
      )
    : deviceAccess(provider, device);

export const viewOf = (
  row: ConnectionRow,
  userId: string,
  device: DeviceSeen | null = null
): Connection => {
  const provider = decodeProvider(row.provider);
  return {
    id: row.id as AgentConnectionId,
    provider,
    harness: harnessOfProvider(provider),
    access: accessOf(row, provider, device),
    label: row.label,
    principal: row.principal,
    shared: row.shared,
    mine: row.ownerUserId === userId,
    status: row.status === "ok" ? "ok" : "broken",
    targets: Option.getOrElse(decodeTargets(row.targets), () => []),
    createdAt: row.createdAt,
  };
};
