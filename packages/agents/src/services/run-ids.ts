import { createHash } from "node:crypto";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { Schema } from "effect";

const RUN_ID_LENGTH = 24;
const decodeRunId = Schema.decodeSync(AgentRunId);

const digest = (...parts: readonly string[]) =>
  createHash("sha256")
    .update(parts.join(":"))
    .digest("hex")
    .slice(0, RUN_ID_LENGTH);

export const hashedRunId = (...parts: readonly string[]) =>
  decodeRunId(`arun_${digest(...parts)}`);

export const triggerRunId = (
  organizationId: string,
  triggerId: string,
  conversationId: string,
  messageId: string
) =>
  hashedRunId(organizationId, "trigger", triggerId, conversationId, messageId);

export const threadKey = (
  organizationId: string,
  conversationId: string,
  threadRootId: string
) => digest(organizationId, "thread", conversationId, threadRootId);

export const scheduleRunId = (
  organizationId: string,
  triggerId: string,
  slot: Date
) => hashedRunId(organizationId, "schedule", triggerId, `${slot.getTime()}`);

export const githubSubjectKey = (
  organizationId: string,
  repositoryId: string,
  number: number
) => digest(organizationId, "github-subject", repositoryId, `${number}`);

export const githubRunId = (
  organizationId: string,
  triggerId: string,
  deliveryId: string
) => hashedRunId(organizationId, "github", triggerId, deliveryId);

export const messageRunId = (
  organizationId: string,
  conversationId: string,
  messageId: string,
  connectionId: string
) =>
  hashedRunId(
    organizationId,
    "message",
    conversationId,
    messageId,
    connectionId
  );
