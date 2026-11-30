import { createHash } from "node:crypto";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { Schema } from "effect";

const RUN_ID_LENGTH = 24;
const decodeRunId = Schema.decodeSync(AgentRunId);

export const hashedRunId = (...parts: readonly string[]) =>
  decodeRunId(
    `arun_${createHash("sha256")
      .update(parts.join(":"))
      .digest("hex")
      .slice(0, RUN_ID_LENGTH)}`
  );

export const triggerRunId = (
  organizationId: string,
  triggerId: string,
  conversationId: string,
  threadRootId: string
) =>
  hashedRunId(
    organizationId,
    "trigger",
    triggerId,
    conversationId,
    threadRootId
  );

export const scheduleRunId = (
  organizationId: string,
  triggerId: string,
  slot: Date
) => hashedRunId(organizationId, "schedule", triggerId, `${slot.getTime()}`);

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
