import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { type AgentPick, RunView } from "@avazal/schema/agents/runs/run";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import {
  PAST_MATCH_LEVELS_PATH,
  PAST_MATCHES_PATH,
  TRIGGER_DESCRIBE_PATH,
  TRIGGER_PREVIEW_PATH,
  TRIGGER_RUNS_PATH,
  TRIGGER_SKIPS_PATH,
  TRIGGERS_PATH,
} from "@avazal/schema/ambient/triggers/api";
import {
  type ComposeDescribeInput,
  ComposeDescribeReply,
} from "@avazal/schema/ambient/triggers/describe";
import {
  type TriggerPreviewInput,
  TriggerPreviewReply,
} from "@avazal/schema/ambient/triggers/github-draft";
import {
  PastMatch,
  type PastMatchesQuery,
  PastMatchLevels,
} from "@avazal/schema/ambient/triggers/past-match";
import { TriggerSkip } from "@avazal/schema/ambient/triggers/skip";
import {
  Trigger,
  type TriggerDraft,
} from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { TriggerRunStarted } from "@avazal/schema/public/triggers";
import { Schema } from "effect";
import { jsonBody, request, requestJson } from "@/lib/network/api";

const triggerPath = (id: TriggerId) =>
  `${TRIGGERS_PATH}/${encodeURIComponent(id)}`;

export const fetchTriggers = (signal?: AbortSignal) =>
  requestJson(Schema.Array(Trigger), TRIGGERS_PATH, { signal });

export const createTrigger = (draft: TriggerDraft) =>
  requestJson(Trigger, TRIGGERS_PATH, jsonBody("POST", draft));

export const updateTrigger = (id: TriggerId, draft: TriggerDraft) =>
  requestJson(Trigger, triggerPath(id), jsonBody("PUT", draft));

export const toggleTrigger = (id: TriggerId, enabled: boolean) =>
  requestJson(
    Trigger,
    `${triggerPath(id)}/enabled`,
    jsonBody("PUT", { enabled })
  );

export const reconnectTrigger = (id: TriggerId, agent: AgentPick) =>
  requestJson(Trigger, `${triggerPath(id)}/agent`, jsonBody("PUT", agent));

export const removeTrigger = async (id: TriggerId) => {
  await request(triggerPath(id), { method: "DELETE" });
};

export const fetchPastMatches = (
  query: PastMatchesQuery,
  signal?: AbortSignal
) =>
  requestJson(Schema.Array(PastMatch), PAST_MATCHES_PATH, {
    ...jsonBody("POST", query),
    signal,
  });

export const markNotAMatch = async (id: TriggerId, message: MessageRef) => {
  await request(`${triggerPath(id)}/misses`, jsonBody("POST", { message }));
};

export const fetchMatchLevels = (
  query: PastMatchesQuery,
  signal?: AbortSignal
) =>
  requestJson(PastMatchLevels, PAST_MATCH_LEVELS_PATH, {
    ...jsonBody("POST", query),
    signal,
  });

export const fetchTriggerRuns = (signal?: AbortSignal) =>
  requestJson(Schema.Array(RunView), TRIGGER_RUNS_PATH, { signal });

export const fetchTriggerSkips = (signal?: AbortSignal) =>
  requestJson(Schema.Array(TriggerSkip), TRIGGER_SKIPS_PATH, { signal });

export const runTriggerNow = (id: TriggerId) =>
  requestJson(TriggerRunStarted, `${triggerPath(id)}/run`, { method: "POST" });

export const retryTriggerRun = (runId: AgentRunId) =>
  requestJson(
    TriggerRunStarted,
    `${TRIGGER_RUNS_PATH}/${encodeURIComponent(runId)}/retry`,
    { method: "POST" }
  );

export const undoChange = async (receiptId: string) => {
  await request(`/v1/ambient/receipts/${encodeURIComponent(receiptId)}/undo`, {
    method: "POST",
  });
};

export const describeTrigger = (input: ComposeDescribeInput) =>
  requestJson<ComposeDescribeReply, typeof ComposeDescribeReply.Encoded>(
    ComposeDescribeReply,
    TRIGGER_DESCRIBE_PATH,
    jsonBody("POST", input)
  );

export const previewGithubTrigger = (input: TriggerPreviewInput) =>
  requestJson(
    TriggerPreviewReply,
    TRIGGER_PREVIEW_PATH,
    jsonBody("POST", input)
  );
