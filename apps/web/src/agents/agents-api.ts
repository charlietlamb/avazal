import {
  type ConnectCredential,
  CREDENTIALS_PATH,
  CredentialView,
} from "@avazal/schema/agents/runs/credentials-api";
import type {
  AgentCredentialId,
  AgentRunId,
} from "@avazal/schema/agents/runs/ids";
import {
  type FollowUp,
  type RunAnswer,
  type RunDraft,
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

export const startRun = (draft: RunDraft) =>
  requestJson(RunView, RUNS_PATH, jsonBody("POST", draft));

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
  requestJson(Schema.Array(CredentialView), CREDENTIALS_PATH, { signal });

export const connectCredential = (input: ConnectCredential) =>
  requestJson(CredentialView, CREDENTIALS_PATH, jsonBody("POST", input));

export const removeCredential = async (id: AgentCredentialId) => {
  await request(`${CREDENTIALS_PATH}/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
};
