import type { AgentPick } from "@avazal/schema/agents/runs/run";
import { TRIGGERS_PATH } from "@avazal/schema/ambient/triggers/api";
import {
  Trigger,
  type TriggerDraft,
} from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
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
