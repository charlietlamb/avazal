import { PrefixedId } from "../../ids/prefixed-id";

export const AgentRunId = PrefixedId("arun_", "AgentRunId");
export type AgentRunId = typeof AgentRunId.Type;

export const AgentConnectionId = PrefixedId("acred_", "AgentConnectionId");
export type AgentConnectionId = typeof AgentConnectionId.Type;

export const AgentDeviceId = PrefixedId("adev_", "AgentDeviceId");
export type AgentDeviceId = typeof AgentDeviceId.Type;

export const DeviceCommandId = PrefixedId("adcmd_", "DeviceCommandId");
export type DeviceCommandId = typeof DeviceCommandId.Type;

export const AskId = PrefixedId("aask_", "AskId");
export type AskId = typeof AskId.Type;
