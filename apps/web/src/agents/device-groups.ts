import type { Access } from "@avazal/schema/agents/connections/access";
import type { Connection } from "@avazal/schema/agents/connections/connection";
import { Array as Arr } from "effect";
import { deviceOf } from "@/agents/agent-labels";

export interface DeviceRow {
  readonly connection: Connection;
  readonly device: Extract<Access, { _tag: "Device" }>;
}

export interface DeviceGroup {
  readonly device: DeviceRow["device"];
  readonly rows: readonly DeviceRow[];
}

export const deviceGroups = (
  connections: readonly Connection[]
): readonly DeviceGroup[] =>
  Object.values(
    Arr.groupBy(
      connections.flatMap((connection) => {
        const device = deviceOf(connection.access);
        return device === null ? [] : [{ connection, device }];
      }),
      ({ device }) => device.deviceId
    )
  ).map((rows) => ({ device: rows[0].device, rows }));
