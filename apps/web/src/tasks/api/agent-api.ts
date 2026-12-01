import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { AgentChoice, AgentPick } from "@avazal/schema/tasks/agent-claim";
import { Task } from "@avazal/schema/tasks/tasks";
import { Schema } from "effect";
import { jsonBody, requestJson } from "@/lib/network/api";
import { itemPath, listPath } from "@/tasks/api/tasks-api";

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

export const fetchAgentChoices = (
  conversationId: ConversationId,
  fileId: ExternalId,
  signal?: AbortSignal
) =>
  requestJson(
    Schema.Array(AgentChoice),
    `${listPath(conversationId, fileId)}/agents/choices`,
    { signal }
  );
