import {
  type FeaturedWorkflowCommand,
  FeaturedWorkflowList,
} from "@avazal/schema/chat-featured-workflows";
import type { ConversationId } from "@avazal/schema/chat-ids";
import { Schema } from "effect";
import { request } from "@/mail/mail-api";
import { operationRequest } from "./operation-request";

const decode = Schema.decodeUnknownSync(FeaturedWorkflowList);
const path = (id: ConversationId) =>
  `/v1/chat/conversations/${id}/featured-workflows`;
export const fetchFeaturedWorkflows = async (id: ConversationId) =>
  decode(await (await request(path(id))).json());
export const writeFeaturedWorkflows = (
  id: ConversationId,
  command: FeaturedWorkflowCommand
) => operationRequest(path(id), "PUT", command, decode);
const SHORTCUT_PATH = /^\/shortcuts\/(Ft[A-Za-z0-9]+)\/?$/;
export const workflowTriggerFromLink = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      url.hostname === "slack.com" &&
      !url.username &&
      !url.password
      ? (SHORTCUT_PATH.exec(url.pathname)?.[1] ?? null)
      : null;
  } catch {
    return null;
  }
};
