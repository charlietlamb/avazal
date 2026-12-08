import { Captain } from "@avazal/harnesses/schema/harness";
import {
  type AuthorizeInput,
  ConnectInput,
  Connection,
} from "@avazal/schema/agents/connections/connection";
import {
  CONNECTIONS_PATH,
  captainsPath,
  OAUTH_PATH,
} from "@avazal/schema/agents/connections/connections-api";
import { Device } from "@avazal/schema/agents/devices/device";
import { DEVICES_PATH } from "@avazal/schema/agents/devices/devices-api";
import type { AskAnswer } from "@avazal/schema/agents/runs/decisions-api";
import type {
  AgentConnectionId,
  AgentRunId,
  AskId,
} from "@avazal/schema/agents/runs/ids";
import {
  type FollowUp,
  type RunAnswer,
  type RunDraft,
  RunView,
} from "@avazal/schema/agents/runs/run";
import { RUNS_PATH, RunSnapshot } from "@avazal/schema/agents/runs/runs-api";
import { ASKS_PATH } from "@avazal/schema/api/agents/decisions";
import { Schema } from "effect";
import { jsonBody, request, requestJson } from "@/lib/network/api";

const runPath = (id: AgentRunId) => `${RUNS_PATH}/${encodeURIComponent(id)}`;

export const fetchRuns = (signal?: AbortSignal) =>
  requestJson(Schema.Array(RunView), RUNS_PATH, { signal });

export const fetchRun = (id: AgentRunId, signal?: AbortSignal) =>
  requestJson(RunSnapshot, runPath(id), { signal });

export const startRun = (draft: RunDraft) =>
  requestJson(RunView, RUNS_PATH, jsonBody("POST", draft));

export const sendFollowUp = async (id: AgentRunId, input: FollowUp) => {
  await request(`${runPath(id)}/messages`, jsonBody("POST", input));
};

export const answerQuestion = async (id: AgentRunId, input: RunAnswer) => {
  await request(`${runPath(id)}/answers`, jsonBody("POST", input));
};

export const decideAsk = async (id: AskId, input: AskAnswer) => {
  await request(
    `${ASKS_PATH}/${encodeURIComponent(id)}`,
    jsonBody("POST", input)
  );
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

const encodeConnectInput = Schema.encodeSync(ConnectInput);

export const connectCredential = (input: ConnectInput) =>
  requestJson(
    Connection,
    CONNECTIONS_PATH,
    jsonBody("POST", encodeConnectInput(input))
  );

export const authorizeConnection = (input: AuthorizeInput) =>
  requestJson(
    Schema.Struct({ url: Schema.String }),
    OAUTH_PATH,
    jsonBody("POST", input)
  );

export const fetchDevices = (signal?: AbortSignal) =>
  requestJson(Schema.Array(Device), DEVICES_PATH, { signal });

export const removeCredential = async (id: AgentConnectionId) => {
  await request(`${CONNECTIONS_PATH}/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
};
