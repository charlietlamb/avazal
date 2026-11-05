import {
  type FeaturedWorkflowCommand,
  FeaturedWorkflowList,
} from "@avazal/schema/chat-featured-workflows";
import type { ConversationId } from "@avazal/schema/chat-ids";
import { Schema } from "effect";
import { json } from "@/chat/chat-http";
import { operationRequest } from "./operation-request";

const decode = Schema.decodeUnknownSync(FeaturedWorkflowList);
const path = (id: ConversationId) =>
  `/v1/chat/conversations/${id}/featured-workflows`;
export const fetchFeaturedWorkflows = async (id: ConversationId) =>
  decode(await json(path(id)));
export const writeFeaturedWorkflows = (
  id: ConversationId,
  command: FeaturedWorkflowCommand
) => operationRequest(path(id), "PUT", command, decode);
