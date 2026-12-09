import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { type AgentPick, RunView } from "@avazal/schema/agents/runs/run";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import {
  PAST_MATCH_LEVELS_PATH,
  PAST_MATCHES_PATH,
  TRIGGER_DESCRIBE_PATH,
  TRIGGER_RUNS_PATH,
  TRIGGER_SKIPS_PATH,
  TRIGGERS_PATH,
} from "@avazal/schema/ambient/triggers/api";
import {
  type DescribeInput,
  DescribeReply,
} from "@avazal/schema/ambient/triggers/describe";
import {
  PastMatch,
  type PastMatchesQuery,
  PastMatchLevels,
} from "@avazal/schema/ambient/triggers/past-match";
import { TriggerSkip } from "@avazal/schema/ambient/triggers/skip";
import {
  type TriggerDraft as WorkspaceDraft,
  Trigger as WorkspaceTrigger,
} from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { TriggerRunStarted } from "@avazal/schema/public/triggers";
import { Data, Schema } from "effect";
import { jsonBody, request, requestJson } from "@/lib/network/api";

import {
  isWorkspaceDraft,
  type Trigger,
  type TriggerDraft,
} from "@/triggers/trigger-model";

class WorkspaceTriggerDraftInvalid extends Data.TaggedError(
  "WorkspaceTriggerDraftInvalid"
)<{ readonly message: string }> {}

const workspaceDraft = (draft: TriggerDraft): WorkspaceDraft => {
  if (!isWorkspaceDraft(draft)) {
    throw new WorkspaceTriggerDraftInvalid({
      message: "Gmail triggers are only available in Ledger.",
    });
  }
  return draft;
};

const triggerPath = (id: TriggerId) =>
  `${TRIGGERS_PATH}/${encodeURIComponent(id)}`;

export const workspaceTriggersApi = {
  list: (signal?: AbortSignal) =>
    requestJson(Schema.Array(WorkspaceTrigger), TRIGGERS_PATH, { signal }),
  create: async (draft: TriggerDraft) =>
    requestJson(
      WorkspaceTrigger,
      TRIGGERS_PATH,
      jsonBody("POST", workspaceDraft(draft))
    ),
  update: async (id: TriggerId, draft: TriggerDraft) =>
    requestJson(
      WorkspaceTrigger,
      triggerPath(id),
      jsonBody("PUT", workspaceDraft(draft))
    ),
  toggle: (id: TriggerId, enabled: boolean) =>
    requestJson(
      WorkspaceTrigger,
      `${triggerPath(id)}/enabled`,
      jsonBody("PUT", { enabled })
    ),
  reconnect: (id: TriggerId, agent: AgentPick) =>
    requestJson(
      WorkspaceTrigger,
      `${triggerPath(id)}/agent`,
      jsonBody("PUT", agent)
    ),
  remove: async (id: TriggerId) => {
    await request(triggerPath(id), { method: "DELETE" });
  },
  pastMatches: (query: PastMatchesQuery, signal?: AbortSignal) =>
    requestJson(Schema.Array(PastMatch), PAST_MATCHES_PATH, {
      ...jsonBody("POST", query),
      signal,
    }),
  notAMatch: async (id: TriggerId, message: MessageRef) => {
    await request(`${triggerPath(id)}/misses`, jsonBody("POST", { message }));
  },
  matchLevels: (query: PastMatchesQuery, signal?: AbortSignal) =>
    requestJson(PastMatchLevels, PAST_MATCH_LEVELS_PATH, {
      ...jsonBody("POST", query),
      signal,
    }),
  runs: (signal?: AbortSignal) =>
    requestJson(Schema.Array(RunView), TRIGGER_RUNS_PATH, { signal }),
  skips: (signal?: AbortSignal) =>
    requestJson(Schema.Array(TriggerSkip), TRIGGER_SKIPS_PATH, { signal }),
  runNow: (id: TriggerId) =>
    requestJson(TriggerRunStarted, `${triggerPath(id)}/run`, {
      method: "POST",
    }),
  retry: (runId: AgentRunId) =>
    requestJson(
      TriggerRunStarted,
      `${TRIGGER_RUNS_PATH}/${encodeURIComponent(runId)}/retry`,
      { method: "POST" }
    ),
  undo: async (receiptId: string) => {
    await request(
      `/v1/ambient/receipts/${encodeURIComponent(receiptId)}/undo`,
      { method: "POST" }
    );
  },
  describe: (input: DescribeInput) =>
    requestJson(DescribeReply, TRIGGER_DESCRIBE_PATH, jsonBody("POST", input)),
};

type TriggerWrites = "create" | "update" | "toggle" | "reconnect";

export type TriggersApi = Omit<
  typeof workspaceTriggersApi,
  "list" | TriggerWrites
> & {
  readonly list: (signal?: AbortSignal) => Promise<readonly Trigger[]>;
} & {
  readonly [K in TriggerWrites]: (
    ...args: Parameters<(typeof workspaceTriggersApi)[K]>
  ) => Promise<Trigger>;
};
