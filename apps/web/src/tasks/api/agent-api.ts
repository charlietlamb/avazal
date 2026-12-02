import { AGENT_CHOICES_PATH } from "@avazal/schema/agents/connections/connections-api";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { AgentChoice, AgentPick } from "@avazal/schema/tasks/agent-claim";
import { Task } from "@avazal/schema/tasks/tasks";
import { Schema } from "effect";
import { jsonBody, requestJson } from "@/lib/network/api";
import { itemPath } from "@/tasks/api/tasks-api";

const encodePick = Schema.encodeSync(AgentPick);

export const pickAgent = (
  conversationId: ConversationId,
  fileId: ExternalId,
  itemId: ExternalId,
  pick: AgentPick
) =>
  requestJson(
    Task,
    `${itemPath(conversationId, fileId, itemId)}/agent`,
    jsonBody("PUT", encodePick(pick))
  );

export const fetchAgentChoices = (signal?: AbortSignal) =>
  requestJson(Schema.Array(AgentChoice), AGENT_CHOICES_PATH, { signal });
