import { AGENT_CHOICES_PATH } from "@avazal/schema/agents/connections/connections-api";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { AgentChoice, AgentPick } from "@avazal/schema/tasks/agent-claim";
import { Task } from "@avazal/schema/tasks/tasks";
import { Schema } from "effect";
import { ApiError, jsonBody, requestJson } from "@/lib/network/api";
import { itemPath, listPath } from "@/tasks/api/tasks-api";

const encodePick = Schema.encodeSync(AgentPick);
const AgentChoices = Schema.Array(AgentChoice);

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
  requestJson(AgentChoices, AGENT_CHOICES_PATH, { signal }).catch(
    (error: unknown) => {
      if (
        error instanceof ApiError &&
        error.status === 404 &&
        error.body === null
      ) {
        return null;
      }
      throw error;
    }
  );

export const fetchListAgentChoices = (
  conversationId: ConversationId,
  fileId: ExternalId,
  signal?: AbortSignal
) =>
  requestJson(
    AgentChoices,
    `${listPath(conversationId, fileId)}/agents/choices`,
    {
      signal,
    }
  );
