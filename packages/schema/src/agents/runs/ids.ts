import { PrefixedId } from "../../ids/prefixed-id";

export const AgentRunId = PrefixedId("arun_", "AgentRunId", "Agent run");
export type AgentRunId = typeof AgentRunId.Type;

export const AgentConnectionId = PrefixedId(
  "acred_",
  "AgentConnectionId",
  "Connected agent account"
);
export type AgentConnectionId = typeof AgentConnectionId.Type;

export const AgentDeviceId = PrefixedId(
  "adev_",
  "AgentDeviceId",
  "Agent device"
);
export type AgentDeviceId = typeof AgentDeviceId.Type;

export const DeviceCommandId = PrefixedId(
  "adcmd_",
  "DeviceCommandId",
  "Command sent to an agent device"
);
export type DeviceCommandId = typeof DeviceCommandId.Type;

export const AskId = PrefixedId(
  "aask_",
  "AskId",
  "A run's question to a person"
);
export type AskId = typeof AskId.Type;
