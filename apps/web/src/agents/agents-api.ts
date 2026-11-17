import { DeviceView } from "@avazal/schema/agents/devices";
import type { StartRunDraft } from "@avazal/schema/agents/run-selection";
import {
  type ConnectInput,
  Connection,
} from "@avazal/schema/agents/connections/connection";
import {
  CONNECTIONS_PATH,
  captainsPath,
} from "@avazal/schema/agents/connections/connections-api";
import { Captain } from "@avazal/schema/agents/runs/harness";
import type {
  AgentConnectionId,
  AgentRunId,
} from "@avazal/schema/agents/runs/ids";
import {
  type FollowUp,
  type RunAnswer,
  RunView,
} from "@avazal/schema/agents/runs/run";
import { RUNS_PATH, RunSnapshot } from "@avazal/schema/agents/runs/runs-api";
import { Schema } from "effect";
import { jsonBody, request, requestJson } from "@/lib/network/api";

const runPath = (id: AgentRunId) => `${RUNS_PATH}/${encodeURIComponent(id)}`;

export const fetchRuns = (signal?: AbortSignal) =>
  requestJson(Schema.Array(RunView), RUNS_PATH, { signal });

export const fetchRun = (id: AgentRunId, signal?: AbortSignal) =>
  requestJson(RunSnapshot, runPath(id), { signal });

export const startRun = (draft: StartRunDraft) => {
  if ("deviceId" in draft) {
    const { deviceId, ...body } = draft;
    return requestJson(
      RunView,
      `/v1/agents/devices/${encodeURIComponent(deviceId)}/runs`,
      jsonBody("POST", body)
    );
  }
  return requestJson(RunView, RUNS_PATH, jsonBody("POST", draft));
};

export const fetchDevices = (signal?: AbortSignal) =>
  requestJson(Schema.Array(DeviceView), "/v1/agents/devices", { signal });

export const sendFollowUp = async (id: AgentRunId, input: FollowUp) => {
  await request(`${runPath(id)}/messages`, jsonBody("POST", input));
};

export const answerQuestion = async (id: AgentRunId, input: RunAnswer) => {
  await request(`${runPath(id)}/answers`, jsonBody("POST", input));
};

export const cancelRun = async (id: AgentRunId) => {
  await request(`${runPath(id)}/cancel`, { method: "POST" });
};

export const fetchCredentials = (signal?: AbortSignal) =>
  requestJson(Schema.Array(Connection), CONNECTIONS_PATH, { signal });

export const fetchCaptains = (
  connectionId: AgentConnectionId,
  targetId: string,
  signal?: AbortSignal
) =>
  requestJson(
    Schema.Array(Captain),
    `${captainsPath(connectionId)}?${new URLSearchParams({ targetId })}`,
    { signal }
  );

export const connectCredential = (input: ConnectInput) =>
  requestJson(Connection, CONNECTIONS_PATH, jsonBody("POST", input));

export const removeCredential = async (id: AgentConnectionId) => {
  await request(`${CONNECTIONS_PATH}/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
};
