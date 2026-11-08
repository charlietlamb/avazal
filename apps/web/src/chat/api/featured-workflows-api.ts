import {
  type FeaturedWorkflowCommand,
  FeaturedWorkflowList,
} from "@avazal/schema/chat/featured-workflows";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { Schema } from "effect";
import { conversationPath } from "@/chat/api/chat-http";
import { requestJson } from "@/lib/network/api";
import { operationRequest } from "./operation-request";

const decode = Schema.decodeUnknownSync(FeaturedWorkflowList);
const path = (id: ConversationId) =>
  `${conversationPath(id)}/featured-workflows`;
export const fetchFeaturedWorkflows = async (id: ConversationId) =>
  requestJson(FeaturedWorkflowList, path(id));
export const writeFeaturedWorkflows = (
  id: ConversationId,
  command: FeaturedWorkflowCommand
) => operationRequest(path(id), "PUT", command, decode);
